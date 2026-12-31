// Podłącza skrzynkę z .env do workflow i je publikuje. Uruchamiane w kontenerze n8n, patrz README.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const env = process.env
const user = env.MAIL_FROM
// Gmail pokazuje hasło aplikacji ze spacjami, które nie są jego częścią
const password = env.IMAP_HOST === 'imap.gmail.com' ? env.MAIL_PASSWORD?.replace(/\s/g, '') : env.MAIL_PASSWORD
if (!user || !password) {
  console.error('Uzupełnij MAIL_FROM i MAIL_PASSWORD w .env, a potem uruchom: docker compose up -d')
  process.exit(1)
}
const account = (host, port, tlsPort) => ({ user, password, host, port: Number(port), secure: Number(port) === tlsPort })
const imap = { id: 'nexusImap', name: 'NEXUS IMAP', type: 'imap', data: account(env.IMAP_HOST, env.IMAP_PORT, 993) }
const smtp = { id: 'nexusSmtp', name: 'NEXUS SMTP', type: 'smtp', data: account(env.SMTP_HOST, env.SMTP_PORT, 465) }

const n8n = (...args) => execFileSync('n8n', args, { stdio: ['ignore', 'pipe', 'inherit'] })
const dir = mkdtempSync(`${tmpdir()}/nexus-`)
const save = (name, data) => {
  writeFileSync(`${dir}/${name}`, JSON.stringify(data), { mode: 0o600 })
  return `--input=${dir}/${name}`
}
try {
  n8n('import:credentials', save('credentials.json', [imap, smtp]))
  for (const file of ['odbior-zgloszen.json', 'wysylka-powiadomien.json']) {
    const workflow = JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
    for (const node of workflow.nodes) {
      const c = { 'n8n-nodes-base.emailReadImap': imap, 'n8n-nodes-base.emailSend': smtp }[node.type]
      if (c) node.credentials = { [c.type]: { id: c.id, name: c.name } }
      // przy skrzynce używanej też prywatnie: pobieraj tylko maile z tym słowem w temacie
      if (c === imap && env.MAIL_SUBJECT) {
        node.parameters.options.customEmailConfig = JSON.stringify(['UNSEEN', ['SUBJECT', env.MAIL_SUBJECT]])
      }
    }
    n8n('import:workflow', save(file, workflow))
    const out = String(n8n('publish:workflow', `--id=${workflow.id}`))
    // "Failed to record an activity entry" dotyczy tylko dziennika n8n, publikacja się udała
    if (/cannot publish|failed(?! to record an activity)/i.test(out)) throw new Error(out)
  }
  console.log('Skrzynka podłączona. Uruchom jeszcze: docker compose restart n8n')
} finally {
  rmSync(dir, { recursive: true })
}
