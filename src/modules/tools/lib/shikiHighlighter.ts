import type { HighlighterCore } from 'shiki/core'
import type { LanguageInput, ThemeInput } from 'shiki/types'

export const CODE_LANGUAGES = [
  ['typescript', 'TypeScript'],
  ['javascript', 'JavaScript'],
  ['python', 'Python'],
  ['java', 'Java'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['c', 'C'],
  ['cpp', 'C++'],
  ['csharp', 'C#'],
  ['php', 'PHP'],
  ['ruby', 'Ruby'],
  ['swift', 'Swift'],
  ['kotlin', 'Kotlin'],
  ['sql', 'SQL'],
  ['json', 'JSON'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['bash', 'Bash'],
  ['xml', 'XML'],
  ['yaml', 'YAML'],
] as const

export const CODE_THEMES = [
  'github-dark',
  'github-light',
  'dracula',
  'one-dark-pro',
  'nord',
  'tokyo-night',
] as const

export type CodeLanguageId = (typeof CODE_LANGUAGES)[number][0]
export type CodeThemeId = (typeof CODE_THEMES)[number]

const LANG_LOADERS: Record<CodeLanguageId, () => Promise<LanguageInput>> = {
  typescript: () => import('shiki/langs/typescript.mjs').then((m) => m.default),
  javascript: () => import('shiki/langs/javascript.mjs').then((m) => m.default),
  python: () => import('shiki/langs/python.mjs').then((m) => m.default),
  java: () => import('shiki/langs/java.mjs').then((m) => m.default),
  go: () => import('shiki/langs/go.mjs').then((m) => m.default),
  rust: () => import('shiki/langs/rust.mjs').then((m) => m.default),
  c: () => import('shiki/langs/c.mjs').then((m) => m.default),
  cpp: () => import('shiki/langs/cpp.mjs').then((m) => m.default),
  csharp: () => import('shiki/langs/csharp.mjs').then((m) => m.default),
  php: () => import('shiki/langs/php.mjs').then((m) => m.default),
  ruby: () => import('shiki/langs/ruby.mjs').then((m) => m.default),
  swift: () => import('shiki/langs/swift.mjs').then((m) => m.default),
  kotlin: () => import('shiki/langs/kotlin.mjs').then((m) => m.default),
  sql: () => import('shiki/langs/sql.mjs').then((m) => m.default),
  json: () => import('shiki/langs/json.mjs').then((m) => m.default),
  html: () => import('shiki/langs/html.mjs').then((m) => m.default),
  css: () => import('shiki/langs/css.mjs').then((m) => m.default),
  bash: () => import('shiki/langs/bash.mjs').then((m) => m.default),
  xml: () => import('shiki/langs/xml.mjs').then((m) => m.default),
  yaml: () => import('shiki/langs/yaml.mjs').then((m) => m.default),
}

const THEME_LOADERS: Record<CodeThemeId, () => Promise<ThemeInput>> = {
  'github-dark': () => import('shiki/themes/github-dark.mjs').then((m) => m.default),
  'github-light': () => import('shiki/themes/github-light.mjs').then((m) => m.default),
  dracula: () => import('shiki/themes/dracula.mjs').then((m) => m.default),
  'one-dark-pro': () => import('shiki/themes/one-dark-pro.mjs').then((m) => m.default),
  nord: () => import('shiki/themes/nord.mjs').then((m) => m.default),
  'tokyo-night': () => import('shiki/themes/tokyo-night.mjs').then((m) => m.default),
}

let corePromise: Promise<HighlighterCore> | null = null
const loadedLangs = new Set<string>()
const loadedThemes = new Set<string>()

async function getHighlighter(): Promise<HighlighterCore> {
  if (!corePromise) {
    corePromise = Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
    ]).then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
      createHighlighterCore({
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      }),
    )
  }
  return corePromise
}

export interface HighlightResult {
  html: string
  bg: string
  fg: string
}

/** 按需加载所选语言与主题的精简 Shiki 高亮器，避免全量打包两百余种闲置语法包 */
export async function highlightCodeSnippet(
  code: string,
  lang: CodeLanguageId,
  theme: CodeThemeId,
): Promise<HighlightResult> {
  const hl = await getHighlighter()

  if (!loadedLangs.has(lang)) {
    const mod = await LANG_LOADERS[lang]()
    await hl.loadLanguage(mod)
    loadedLangs.add(lang)
  }
  if (!loadedThemes.has(theme)) {
    const mod = await THEME_LOADERS[theme]()
    await hl.loadTheme(mod)
    loadedThemes.add(theme)
  }

  const themeObj = hl.getTheme(theme)
  return {
    html: hl.codeToHtml(code, { lang, theme }),
    bg: themeObj.bg || '#1e1e1e',
    fg: themeObj.fg || '#e5e7eb',
  }
}
