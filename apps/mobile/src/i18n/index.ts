import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import pl from './pl.json';

export const resources = { pl: { translation: pl } } as const;

// Polish only for now; the structure is ready for EN/UA/DE (doc, section 9.6).
const i18n = createInstance();
void i18n.use(initReactI18next).init({
  resources,
  lng: 'pl',
  fallbackLng: 'pl',
  interpolation: { escapeValue: false },
  returnObjects: true,
  // Resources are bundled, so initialise synchronously: no flash of missing text.
  initAsync: false,
});

export default i18n;
