import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { build } from 'vite'

const bundle = await build({
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const result = Array.isArray(bundle) ? bundle[0] : bundle

if (!('output' in result)) throw new Error('离线构建未返回可内嵌的产物')

const files = result.output
const [entry, ...extraScripts] = files.filter((file) => file.type === 'chunk')
const html = files.find((file) => file.type === 'asset' && file.fileName === 'index.html')
const styles = files.filter((file) => file.type === 'asset' && file.fileName.endsWith('.css'))
if (!entry?.isEntry || extraScripts.length || entry.imports.length || entry.dynamicImports.length || !html || styles.length !== 1 || files.length !== 3) {
  throw new Error('离线构建应只包含入口 HTML、一份脚本和一份样式')
}

const svg = await readFile('public/favicon.svg')
const template = String(html.source)
const scriptTag = /<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/
const styleTag = /<link\b[^>]*\brel="stylesheet"[^>]*>/
const iconPath = 'href="./favicon.svg"'
if (!scriptTag.test(template) || !styleTag.test(template) || !template.includes(iconPath)) {
  throw new Error('找不到离线页面需要替换的资源标签')
}

const standalone = template
  .replace(scriptTag, () => `<script type="module">${entry.code.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(styleTag, () => `<style>${String(styles[0].source).replace(/<\/style/gi, '<\\/style')}</style>`)
  .replace(iconPath, `href="data:image/svg+xml;base64,${svg.toString('base64')}"`)

const destination = resolve(process.argv[2] ?? 'delivery/PIL_Time_Archive.html')
await mkdir(dirname(destination), { recursive: true })
await writeFile(destination, standalone)
console.log(`单文件离线版已生成。${destination}`)
