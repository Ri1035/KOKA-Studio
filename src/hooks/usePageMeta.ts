import { useEffect } from 'react'

const SITE_URL = 'https://toolbox-3uy.pages.dev'

/** 路由切换时动态更新页面标题、描述、canonical 与 JSON-LD 结构化数据 */
export function usePageMeta(title: string, description: string) {
  useEffect(() => {
    const path = window.location.pathname
    document.title = `${title} - TOOLBOX 在线工具集`

    const desc = document.querySelector('meta[name="description"]')
    if (desc) desc.setAttribute('content', description)

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = `${SITE_URL}${path}`

    const scriptId = 'page-jsonld'
    document.getElementById(scriptId)?.remove()
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.id = scriptId
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: title,
      description,
      url: `${SITE_URL}${path}`,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
    })
    document.head.appendChild(script)
  }, [title, description])
}
