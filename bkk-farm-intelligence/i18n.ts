import { notFound } from 'next/navigation';
import { getRequestConfig } from 'next-intl/server';

const locales = ['en', 'ur', 'roman-ur'];

export default getRequestConfig(async (arg) => {
  // next-intl v4 uses `requestLocale` which might be a promise or a string.
  let locale = (arg as any).requestLocale;
  if (locale instanceof Promise) {
    locale = await locale;
  } else if (!locale && (arg as any).locale) {
    locale = (arg as any).locale;
  }
  
  if (!locales.includes(locale)) notFound();

  return {
    locale,
    messages: (await import(`./messages/${locale}.json`)).default
  };
});
