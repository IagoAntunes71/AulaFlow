import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { sql } from '@/lib/db';

export async function POST(req: Request) {
    const dados = await req.json().catch(() => null);
    const token = dados?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
        return Response.json({ mensagem: 'Código inválido.' }, { status: 400 });
    }
    const [aula] = await sql`
        SELECT coalesce(nullif(a.aluno_nome,''),a.nome_aluno,'Aluno') AS aluno, p.nome AS professor,
            u.nome AS unidade, nullif(btrim(a.responsavel_nome), '') AS responsavel, a.materia, to_char(a.data,'DD/MM/YYYY') AS dia,
            to_char(coalesce(a.hora_inicio,a.horario),'HH24:MI') AS inicio,
            to_char(a.hora_fim,'HH24:MI') AS fim
        FROM agendamentos a
        LEFT JOIN professores p ON p.id = a.professor_id
        LEFT JOIN unidades u ON u.id = a.unidade_id
        WHERE a.resposta_whatsapp_hash = ${createHash('sha256').update(token).digest('hex')}
            AND a.status = 'confirmado' AND a.excluido_em IS NULL
            AND ((a.data + coalesce(a.hora_inicio,a.horario)) AT TIME ZONE 'America/Bahia') > now()
    `;
    if (!aula) return Response.json({ mensagem: 'Comprovante indisponível.' }, { status: 404 });
    const responsavel = String(aula.responsavel || '').trim();
    const logo = await readFile(join(process.cwd(), 'public', 'logo-r4.png'));
    const campos = [
        { icone: 'M2 9l10-5 10 5-10 5z M6 11v5c4 3 8 3 12 0v-5 M22 9v7', cor: '#d7ead7', rotulo: 'Aluno(a)', valor: aula.aluno },
        { icone: 'M3 5h18v14H3z M7 15l3-3 3 2 4-4', cor: '#ffe0ad', rotulo: 'Professor(a)', valor: aula.professor },
        { icone: 'M4 20l4-1L21 6l-3-3L5 16z M15 6l3 3', cor: '#fae5b7', rotulo: 'Matéria', valor: aula.materia },
        { icone: 'M12 22s7-8 7-13a7 7 0 0 0-14 0c0 5 7 13 7 13z M15 9a3 3 0 1 0-6 0 3 3 0 0 0 6 0z', cor: '#d6eeea', rotulo: 'Unidade', valor: aula.unidade },
        { icone: 'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M7 14h2 M12 14h2 M7 17h2', cor: '#f8d6cb', rotulo: 'Data', valor: aula.dia },
        { icone: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 6v6l4 3', cor: '#d4e8f2', rotulo: 'Horário', valor: [aula.inicio, aula.fim].filter(Boolean).join(' – ') },
    ];
    return new ImageResponse(
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: '36px 54px', background: '#f8f3e5', color: '#2d1713', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <img src={`data:image/png;base64,${logo.toString('base64')}`} width={118} height={118} alt="R4 Ensina" style={{ objectFit: 'contain' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 34 }}>
                    <span style={{ fontWeight: 800 }}>R4 ENSINA</span>
                    <span>· Comprovante da aula</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 143, height: 116, borderRadius: 44, background: '#13767a', border: '4px solid #79ba89', color: '#fff', fontWeight: 800 }}>
                    <svg width="46" height="46" viewBox="0 0 24 24"><path d="M4 12l5 5L20 6" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <span style={{ fontSize: 17, marginTop: 7 }}>CONFIRMADO!</span>
                </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginTop: 14 }}>
                <div style={{ fontSize: responsavel.length > 45 ? 32 : 53, fontWeight: 800, maxWidth: 1000, lineHeight: 1.12 }}>
                    {responsavel ? `Olá, ${responsavel.slice(0, 120)}!` : 'Olá, responsável!'}
                </div>
                <div style={{ fontSize: 30, marginTop: 8 }}>Aula confirmada com sucesso!</div>
            </div>
            <div style={{ display: 'flex', position: 'relative', margin: '36px auto 0', width: 970 }}>
                <div style={{ position: 'absolute', display: 'flex', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 44, background: '#b9432d', transform: 'rotate(2deg)' }} />
                <div style={{ position: 'absolute', display: 'flex', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 44, background: 'linear-gradient(120deg, #153b54, #168986)', transform: 'rotate(-3deg)' }} />
                <div style={{ display: 'flex', width: '100%', padding: 12, borderRadius: 42, background: '#fdf8ec', boxShadow: '0 10px 18px #2d171333' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', width: '100%', padding: '18px 24px', border: '3px dashed #197b80', borderRadius: 32 }}>
                        {campos.map(({ icone, cor, rotulo, valor }) => (
                            <div key={rotulo} style={{ display: 'flex', alignItems: 'center', width: '50%', minHeight: 113, padding: '10px 12px', gap: 16 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 64, height: 64, flexShrink: 0, fontSize: 32, borderRadius: 32, background: cor }}>
                                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#244c4f" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icone} /></svg>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                    <div style={{ fontSize: 22 }}>{rotulo}</div>
                                    <div style={{ fontSize: 27, fontWeight: 800, lineHeight: 1.12, overflowWrap: 'break-word' }}>{String(valor || '—').slice(0, 100)}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div style={{ position: 'absolute', display: 'flex', bottom: 24, left: 68, color: '#13767a', fontSize: 28 }}>*</div>
            <div style={{ position: 'absolute', display: 'flex', bottom: 34, right: 68, color: '#bd522b', fontSize: 36 }}>*</div>
        </div>,
        { width: 1200, height: 850, headers: { 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline; filename="comprovante-r4.png"' } },
    );
}
