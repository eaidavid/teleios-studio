// Comandos de administrador. Na VPS:
//   docker compose -p teleios-radar exec radar node api/src/cli.js senha email@exemplo.com
import { migrate, pool } from './db.js';
import { criarLinkSenha } from './auth.js';

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'senha' && arg) {
    await migrate();
    const l = await criarLinkSenha(arg);
    if (!l) { console.error('Não existe usuário com esse e-mail.'); process.exitCode = 1; } else console.log(`Abra este link em até 30 minutos para criar a senha nova de ${l.email}:\n${l.url}`);
  } else { console.log('Uso: node api/src/cli.js senha <e-mail>'); process.exitCode = 1; }
} finally { await pool.end(); }
