import { browser } from '$app/environment';
import { type Locale, translations, type Translations } from '$lib/i18n';

// The server writes the locale into <html lang>, so the first client render matches it
function getInitialLocale(): Locale {
	return browser && document.documentElement.lang === 'en' ? 'en' : 'nl';
}

let _locale = $state<Locale>(getInitialLocale());

export function getLocale(): Locale { return _locale; }

export function getT(): typeof translations[Locale] { return translations[_locale]; }

/** Dutch or English text, for copy that is used in one place. Reactive, like getT(). */
export function L(nl: string, en: string): string {
	return _locale === 'nl' ? nl : en;
}

/** BCP 47 tag for dates and numbers */
export function getDateLocale(): string {
	return _locale === 'nl' ? 'nl-NL' : 'en-GB';
}

/** Called by the root layout right before a synchronous server render. */
export function setServerLocale(value: Locale) {
	if (!browser) _locale = value;
}

export function setLocale(value: Locale) {
	_locale = value;
	if (!browser) return;
	document.documentElement.lang = value;
	document.cookie = `locale=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function toggleLocale() {
	setLocale(_locale === 'en' ? 'nl' : 'en');
}

export function getTranslation(transl: Translations, path: string): string {
	const keys = path.split('.');
	let value: unknown = transl;
	for (const key of keys) {
		value = (value as Record<string, unknown>)[key];
		if (value === undefined) return path;
	}
	return value as string;
}
