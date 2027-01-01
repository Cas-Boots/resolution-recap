// Internationalization support for the app

export type Locale = 'en' | 'nl';

export interface Translations {
	// General
	appName: string;
	loading: string;
	save: string;
	cancel: string;
	delete: string;
	edit: string;
	add: string;
	share: string;
	copy: string;
	copied: string;
	
	// Navigation
	nav: {
		history: string;
		countries: string;
	};
	
	// Dashboard
	dashboard: {
		thisMonth: string;
		thisWeek: string;
		today: string;
	};
	
	// Stats
	stats: {
		overview: string;
		goals: string;
		streaks: string;
		calendar: string;
		insights: string;
		compare: string;
	};
	
	// Metrics
	log: {
		season: string;
		noSeason: string;
		goalTitle: string;
		goalIntro: string;
		goalUntil: string;
		goalFixed: string;
		goalOnce: string;
		changeGoal: string;
		what: string;
		sport: string;
		when: string;
		photo: string;
		photoFailed: string;
		savedOffline: string;
		saveFailed: string;
		waiting: string;
		confirmDelete: string;
		logout: string;
		switchLanguage: string;
	};
	metrics: {
		sporting: string;
		cakesEaten: string;
	};
	
	// Sports
	sports: {
		running: string;
		cycling: string;
		swimming: string;
		gym: string;
		yoga: string;
		hiking: string;
		mountainBiking: string;
		kickScooter: string;
		tennis: string;
		padel: string;
		football: string;
		basketball: string;
		hockey: string;
		volleyball: string;
		climbing: string;
		bouldering: string;
		skiing: string;
		indoorSkiing: string;
		iceSkating: string;
		roadSkating: string;
		snowboarding: string;
		sledding: string;
		physio: string;
		boxing: string;
		martialArts: string;
		dance: string;
		hyrox: string;
		kayaking: string;
		rafting: string;
		canyoning: string;
		rowing: string;
		bootcamp: string;
		pilates: string;
		badminton: string;
		squash: string;
		tableTennis: string;
		korfball: string;
		paddleboarding: string;
		golf: string;
		other: string;
	};
	
	// Achievements
	achievements: {
		title: string;
		firstSteps: string;
		gettingStarted: string;
		quarterCentury: string;
		halfCentury: string;
		centuryClub: string;
		doubleCentury: string;
		hatTrick: string;
		weekWarrior: string;
		fortnightFighter: string;
		monthMaster: string;
	};
}

export const translations: Record<Locale, Translations> = {
	en: {
		appName: 'Resolution Recap',
		loading: 'Loading...',
		save: 'Save',
		cancel: 'Cancel',
		delete: 'Delete',
		edit: 'Edit',
		add: 'Add',
		share: 'Share',
		copy: 'Copy',
		copied: 'Copied!',
		
		nav: {
			history: 'History',
			countries: 'Countries',
		},
		
		dashboard: {
			thisMonth: 'This Month',
			thisWeek: 'This Week',
			today: 'Today',
		},
		
		stats: {
			overview: 'Overview',
			goals: 'Goals',
			streaks: 'Streaks',
			calendar: 'Calendar',
			insights: 'Insights',
			compare: 'Compare',
		},
		
		log: {
			season: 'Season',
			noSeason: 'There is no active season yet.',
			goalTitle: 'Your sporting goal for',
			goalIntro: 'How many times will you work out this year? Set your goal before logging.',
			goalUntil: 'You can change this up to and including',
			goalFixed: 'The first week is over, so your goal is final.',
			goalOnce: 'The first week is over: you can set your goal once, after that it is final.',
			changeGoal: 'Change goal',
			what: 'What?',
			sport: 'Which sport?',
			when: 'When?',
			photo: 'Photo (required)',
			photoFailed: 'This photo could not be read. Try another one.',
			savedOffline: 'Saved on this device. It will be sent once you are online.',
			saveFailed: 'Saving failed. Please try again.',
			waiting: 'waiting to be sent',
			confirmDelete: 'Delete this entry?',
			logout: 'Log out',
			switchLanguage: 'Nederlands',
		},

		metrics: {
			sporting: 'Sporting',
			cakesEaten: 'Cakes Eaten',
		},
		
		sports: {
			running: 'Running',
			cycling: 'Cycling',
			swimming: 'Swimming',
			gym: 'Gym',
			yoga: 'Yoga',
			hiking: 'Hiking',
			mountainBiking: 'Mountain Biking',
			kickScooter: 'Kick Scooter',
			tennis: 'Tennis',
			padel: 'Padel',
			football: 'Football',
			basketball: 'Basketball',
			hockey: 'Hockey',
			volleyball: 'Volleyball',
			climbing: 'Climbing',
			bouldering: 'Bouldering',
			skiing: 'Skiing',
			indoorSkiing: 'Indoor Skiing (Treadmill)',
			iceSkating: 'Ice Skating',
			roadSkating: 'Road Skating',
			snowboarding: 'Snowboarding',
			sledding: 'Sledding',
			physio: 'Physio',
			boxing: 'Boxing',
			martialArts: 'Martial Arts',
			dance: 'Dance',
			hyrox: 'Hyrox',
			kayaking: 'Kayaking',
			rafting: 'Rafting',
			canyoning: 'Canyoning',
			rowing: 'Rowing',
			bootcamp: 'Bootcamp',
			pilates: 'Pilates',
			badminton: 'Badminton',
			squash: 'Squash',
			tableTennis: 'Table Tennis',
			korfball: 'Korfball',
			paddleboarding: 'Paddleboarding',
			golf: 'Golf',
			other: 'Other',
		},
		
		achievements: {
			title: 'Achievements',
			firstSteps: 'First Steps',
			gettingStarted: 'Getting Started',
			quarterCentury: 'Quarter Century',
			halfCentury: 'Half Century',
			centuryClub: 'Century Club',
			doubleCentury: 'Double Century',
			hatTrick: 'Hat Trick',
			weekWarrior: 'Week Warrior',
			fortnightFighter: 'Fortnight Fighter',
			monthMaster: 'Month Master',
		},
	},
	
	nl: {
		appName: 'Voornemens Recap',
		loading: 'Laden...',
		save: 'Opslaan',
		cancel: 'Annuleren',
		delete: 'Verwijderen',
		edit: 'Bewerken',
		add: 'Toevoegen',
		share: 'Delen',
		copy: 'Kopiëren',
		copied: 'Gekopieerd!',
		
		nav: {
			history: 'Historie',
			countries: 'Landen',
		},
		
		dashboard: {
			thisMonth: 'Deze Maand',
			thisWeek: 'Deze Week',
			today: 'Vandaag',
		},
		
		stats: {
			overview: 'Overzicht',
			goals: 'Doelen',
			streaks: 'Reeksen',
			calendar: 'Kalender',
			insights: 'Inzichten',
			compare: 'Vergelijken',
		},
		
		log: {
			season: 'Seizoen',
			noSeason: 'Er is nog geen actief seizoen.',
			goalTitle: 'Jouw sportdoel voor',
			goalIntro: 'Hoe vaak ga je dit jaar sporten? Stel eerst je doel in, daarna kun je loggen.',
			goalUntil: 'Je kunt dit wijzigen tot en met',
			goalFixed: 'De eerste week is voorbij, dus je doel staat vast.',
			goalOnce: 'De eerste week is voorbij: je kunt je doel één keer instellen, daarna staat het vast.',
			changeGoal: 'Doel wijzigen',
			what: 'Wat?',
			sport: 'Welke sport?',
			when: 'Wanneer?',
			photo: 'Foto (verplicht)',
			photoFailed: 'Deze foto kan niet worden gelezen. Probeer een andere.',
			savedOffline: 'Bewaard op dit apparaat. Wordt verstuurd zodra je online bent.',
			saveFailed: 'Opslaan is niet gelukt. Probeer het opnieuw.',
			waiting: 'wacht op verzending',
			confirmDelete: 'Deze log verwijderen?',
			logout: 'Uitloggen',
			switchLanguage: 'English',
		},

		metrics: {
			sporting: 'Gesport',
			cakesEaten: 'Taart gegeten',
		},
		
		sports: {
			running: 'Hardlopen',
			cycling: 'Fietsen',
			swimming: 'Zwemmen',
			gym: 'Fitness',
			yoga: 'Yoga',
			hiking: 'Wandelen',
			mountainBiking: 'Mountainbiken',
			kickScooter: 'Steppen',
			tennis: 'Tennis',
			padel: 'Padel',
			football: 'Voetbal',
			basketball: 'Basketbal',
			hockey: 'Hockey',
			volleyball: 'Volleybal',
			climbing: 'Klimmen',
			bouldering: 'Boulderen',
			skiing: 'Skiën',
			indoorSkiing: 'Indoor skiën (lopende band)',
			iceSkating: 'Schaatsen op ijs',
			roadSkating: 'Skeeleren',
			snowboarding: 'Snowboarden',
			sledding: 'Rodelen',
			physio: 'Fysio',
			boxing: 'Boksen',
			martialArts: 'Vechtsporten',
			dance: 'Dansen',
			hyrox: 'Hyrox',
			kayaking: 'Kajakken',
			rafting: 'Raften',
			canyoning: 'Canyoning',
			rowing: 'Roeien',
			bootcamp: 'Bootcamp',
			pilates: 'Pilates',
			badminton: 'Badminton',
			squash: 'Squash',
			tableTennis: 'Tafeltennis',
			korfball: 'Korfbal',
			paddleboarding: 'Suppen',
			golf: 'Golfen',
			other: 'Anders',
		},
		
		achievements: {
			title: 'Prestaties',
			firstSteps: 'Eerste Stappen',
			gettingStarted: 'Aan de Slag',
			quarterCentury: 'Kwart Eeuw',
			halfCentury: 'Halve Eeuw',
			centuryClub: 'Eeuw Club',
			doubleCentury: 'Dubbele Eeuw',
			hatTrick: 'Hattrick',
			weekWarrior: 'Week Strijder',
			fortnightFighter: 'Twee Weken Vechter',
			monthMaster: 'Maand Meester',
		},
	},
};



// Translate metric names using database translations (preferred) or fallback to hardcoded
export function translateMetric(metricName: string, locale: Locale, nameNl?: string | null): string {
	// If Dutch locale and we have a database translation, use it
	if (locale === 'nl' && nameNl) {
		return nameNl;
	}
	
	// Fallback to hardcoded translations for legacy support
	const key = metricName
		.toLowerCase()
		.replace(/\s+(.)/g, (_, char) => char.toUpperCase())
		.replace(/\s+/g, '') as keyof Translations['metrics'];
	
	const metricsTranslations = translations[locale].metrics as Record<string, string>;
	if (Object.hasOwn(metricsTranslations, key) && metricsTranslations[key]) {
		return metricsTranslations[key];
	}
	
	return metricName;
}
