// Self-check do parser Markdown (rich/inline) — roda com: node check.cjs
// Extrai rich/inline/el do index.html e executa com um DOM mínimo.
const fs = require('fs'), path = require('path')
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
const js = html.match(/<script[^>]*>([\s\S]*)<\/script>/)[1]
const pick = name => {
  const i = js.indexOf('function ' + name + '(')
  let depth = 0
  for (let k = js.indexOf('{', i); k < js.length; k++) {
    if (js[k] === '{') depth++
    else if (js[k] === '}' && --depth === 0) return js.slice(i, k + 1)
  }
  throw new Error('não achei ' + name)
}
class N {
  constructor(tag) { this.tag = tag; this.text = ''; this.children = []; this.rows = []; this.parent = null }
  append(...c) {
    for (const x of c) {
      if (x && x.tag !== undefined) { x.parent = this; this.children.push(x); if (x.tag === 'tr') this.rows.push(x) }
      else this.children.push(x)
    }
  }
}
global.document = {
  createTextNode: t => ({ text: t }),
  createDocumentFragment: () => new N('#frag'),
  createElement: t => new N(t),
}
const code = [pick('el'), pick('rich'), pick('inline')].join('\n') + '\n;module.exports={rich}'
const { rich } = (() => { const m = { exports: {} }; new Function('module', 'document', code)(m, global.document); return m.exports })()
const flat = n => n.tag ? [n.tag, ...(n.children || []).map(flat).flat()] : [...(n.children || []).map(flat).flat()]
const out = new N('div')
rich(out, [
  '## Resumo',
  '',
  '**Negrito** e *itálico* e `código` e [site](https://claude.ai/chat).',
  '',
  '- um',
  '- dois',
  '',
  '1. primeiro',
  '2. segundo',
  '',
  '| Parâmetro | Valor |',
  '| --- | --- |',
  '| FE | 55% |',
  '',
  '> citação',
  '',
  '```js',
  'const x = 1',
  '```',
].join('\n'))
const tags = flat(out)
const must = ['h4', 'strong', 'em', 'code', 'a', 'ul', 'li', 'ol', 'table', 'tr', 'th', 'td', 'blockquote', 'pre']
const missing = must.filter(t => !tags.includes(t))
if (missing.length) { console.error('FALHOU — faltando:', missing, '\nobtido:', tags.join(' ')); process.exit(1) }
if (tags.filter(t => t === 'li').length !== 4) { console.error('FALHOU — li:', tags); process.exit(1) }
// HTML cru nunca é interpretado
const raw = new N('div'); rich(raw, '<img src=x onerror=alert(1)>')
if (flat(raw).includes('img')) { console.error('FALHOU — HTML cru renderizado'); process.exit(1) }
console.log('rich(): OK —', tags.join(' '))
