import { useEffect, useState } from 'react'

export type Locale = 'ko' | 'en' | 'vi' | 'zh' | 'ne' | 'km' | 'id' | 'fil' | 'my' | 'th' | 'si'
type Dictionary = Record<string, string>
const emptyDictionary: Dictionary = {}

const localeLoaders: Partial<Record<Locale, () => Promise<{ default: Dictionary }>>> = {
  vi: () => import('./locales/vi'),
  zh: () => import('./locales/zh'),
  ne: () => import('./locales/ne'),
  km: () => import('./locales/km'),
  id: () => import('./locales/id'),
  fil: () => import('./locales/fil'),
  my: () => import('./locales/my'),
  th: () => import('./locales/th'),
  si: () => import('./locales/si'),
}

export function useLocaleTranslations(locale: Locale): Dictionary {
  const [loaded, setLoaded] = useState<{ locale: Locale; dictionary: Dictionary } | null>(null)

  useEffect(() => {
    const load = localeLoaders[locale]
    if (!load) return
    let active = true
    void load().then(module => {
      if (active) setLoaded({ locale, dictionary: module.default })
    })
    return () => { active = false }
  }, [locale])

  return loaded?.locale === locale ? loaded.dictionary : emptyDictionary
}
