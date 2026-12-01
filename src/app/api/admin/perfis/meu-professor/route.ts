import { NextResponse } from 'next/server';
import { criarTokenSessaoAdmin, lerSessaoAdmin, NOME_COOKIE_ADMIN } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { obterAgoraBahia } from '@/lib/horarios-reforco';

const privado = { 'Cache-Control': 'private, no-store' };

function erro(mensagem: string, status: number) {
    return NextResponse.json({ error: mensagem }, { status, headers: privado });
}

function cpfValido(cpf: string) {
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
    for (const tamanho of [9, 10]) {
        const soma = cpf.slice(0, tamanho).split('').reduce(
            (total, digito, indice) => total + Number(digito) * (tamanho + 1 - indice), 0,
        );
        if ((soma * 10) % 11 % 10 !== Number(cpf[tamanho])) return false;
    }
    return true;
}

function nascimentoValido(data: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data < '1900-01-01' || data > obterAgoraBahia().dataISO) return false;
    const parsed = new Date(data + 'T00:00:00Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === data;
}

export async function GET() {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Entre na sua conta para consultar o perfil.', 401);
    if (sessao.role !== 'professor') return erro('Acesso restrito ao professor.', 403);
    try {
        const [perfil] = await sql`
            SELECT nome, email, data_nascimento::text AS data_nascimento, telefone, cpf
            FROM admins_sistema
            WHERE id = ${sessao.id} AND role = 'professor' AND ativo IS TRUE
        `;
        if (!perfil) return erro('Perfil indisponível.', 403);
        return NextResponse.json({ perfil }, { headers: privado });
    } catch {
        return erro('Não foi possível carregar seu perfil.', 500);
    }
}

export async function PATCH(request: Request) {
    const sessao = await lerSessaoAdmin();
    if (!sessao) return erro('Entre na sua conta para alterar o perfil.', 401);
    if (sessao.role !== 'professor') return erro('Acesso restrito ao professor.', 403);
    const dados = await request.json().catch(() => null);
    if (!dados || !['nome', 'email', 'data_nascimento', 'telefone', 'cpf'].every((campo) => typeof dados[campo] === 'string')) {
        return erro('Preencha os campos do perfil e tente novamente.', 400);
    }

    const nome = dados.nome.trim();
    const email = dados.email.trim().toLowerCase();
    const nascimento = dados.data_nascimento.trim();
    const telefone = dados.telefone.replace(/[ +().-]/g, '');
    const cpf = dados.cpf.replace(/[ .-]/g, '');
    if (nome.length < 2 || nome.length > 150) return erro('Informe um nome com 2 a 150 caracteres.', 400);
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro('Informe um e-mail válido.', 400);
    if (nascimento && !nascimentoValido(nascimento)) return erro('Informe uma data de nascimento válida.', 400);
    if (telefone && !/^(?:55)?\d{10,11}$/.test(telefone)) return erro('Informe um telefone com DDD.', 400);
    if (cpf && !cpfValido(cpf)) return erro('Informe um CPF válido.', 400);

    try {
        const [conta] = await sql`
            WITH anterior AS (
                SELECT id, nome FROM admins_sistema
                WHERE id = ${sessao.id} AND role = 'professor' AND ativo IS TRUE
                FOR UPDATE
            ), conta AS (
                UPDATE admins_sistema AS a
                SET nome = ${nome}, email = ${email}, data_nascimento = ${nascimento || null}::date,
                    telefone = ${telefone || null}, cpf = ${cpf || null}
                FROM anterior
                WHERE a.id = anterior.id
                RETURNING a.id, a.nome, a.email, a.foto_url, a.professor_id,
                    a.data_nascimento::text AS data_nascimento, a.telefone, a.cpf,
                    a.nome IS DISTINCT FROM anterior.nome AS nome_alterado
            ), cadastro AS (
                UPDATE professores AS p
                SET nome = conta.nome
                FROM conta JOIN professores AS vinculo ON vinculo.id = conta.professor_id
                WHERE (p.id = vinculo.id OR nullif(p.grupo_professor, '') = nullif(vinculo.grupo_professor, ''))
                  AND p.nome IS DISTINCT FROM conta.nome
                  AND conta.nome_alterado
            )
            SELECT * FROM conta
        `;
        if (!conta) return erro('Perfil indisponível.', 403);

        const { id, nome: nomeSalvo, email: emailSalvo, foto_url, professor_id, data_nascimento } = conta;
        const perfilAtual = { id, nome: nomeSalvo, email: emailSalvo, foto_url, professor_id, role: 'professor' as const };
        const resposta = NextResponse.json({
            perfilAtual,
            perfil: { nome: nomeSalvo, email: emailSalvo, data_nascimento, telefone: conta.telefone, cpf: conta.cpf },
        }, { headers: privado });
        resposta.cookies.set(NOME_COOKIE_ADMIN, criarTokenSessaoAdmin(perfilAtual), {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            maxAge: 60 * 60 * 24 * 30,
        });
        return resposta;
    } catch (falha) {
        if ((falha as { code?: string })?.code === '23505') return erro('Já existe um cadastro com esses dados. Confira o e-mail.', 409);
        return erro('Não foi possível salvar seu perfil.', 500);
    }
}
