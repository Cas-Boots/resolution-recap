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
		home: string;
		stats: string;
		add: string;
		settings: string;
		history: string;
		countries: string;
	};
	
	// Dashboard
	dashboard: {
		title: string;
		quickAdd: string;
		todayProgress: string;
		weekProgress: string;
		streak: string;
		totalEntries: string;
		noEntries: string;
		welcome: string;
		welcomeSubtitle: string;
		todaysActivity: string;
		noActivityYet: string;
		getStarted: string;
		tapToLog: string;
		allTime: string;
		thisMonth: string;
		thisWeek: string;
		today: string;
		noActiveSeason: string;
		entries: string;
		entry: string;
		recentActivity: string;
		noRecentEntries: string;
		person: string;
		tapQuickAdd: string;
		selectActivity: string;
		buildStreaks: string;
		logDaily: string;
		reachGoals: string;
		watchProgress: string;
		needAdjust: string;
		fullForm: string;
	};
	
	// Stats
	stats: {
		leaderboard: string;
		overview: string;
		goals: string;
		monthly: string;
		streaks: string;
		calendar: string;
		insights: string;
		compare: string;
		total: string;
		projected: string;
		pace: string;
		dayOf: string;
		previousSeasons: string;
		seeHowWeDid: string;
	};
	
	// Metrics
	log: {
		season: string;
		viewingPast: string;
		backToActive: string;
		noSeason: string;
		goalTitle: string;
		goalIntro: string;
		goalUntil: string;
		goalFixed: string;
		goalOnce: string;
		changeGoal: string;
		saveGoal: string;
		what: string;
		sport: string;
		when: string;
		photo: string;
		addPhoto: string;
		changePhoto: string;
		photoFailed: string;
		submit: string;
		saved: string;
		savedOffline: string;
		saveFailed: string;
		waiting: string;
		mine: string;
		delete: string;
		confirmDelete: string;
		logout: string;
		switchLanguage: string;
		languageFlag: string;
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
		other: string;
	};
	
	// Achievements
	achievements: {
		title: string;
		unlocked: string;
		locked: string;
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
	
	// Time
	time: {
		today: string;
		yesterday: string;
		thisWeek: string;
		thisMonth: string;
		days: string;
		weeks: string;
		months: string;
	};
	
	// Days of week
	days: {
		sunday: string;
		monday: string;
		tuesday: string;
		wednesday: string;
		thursday: string;
		friday: string;
		saturday: string;
	};
	
	// Months
	months: {
		january: string;
		february: string;
		march: string;
		april: string;
		may: string;
		june: string;
		july: string;
		august: string;
		september: string;
		october: string;
		november: string;
		december: string;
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
			home: 'Home',
			stats: 'Stats',
			add: 'Add Entry',
			settings: 'Settings',
			history: 'History',
			countries: 'Countries',
		},
		
		dashboard: {
			title: 'Dashboard',
			quickAdd: 'Quick Add',
			todayProgress: "Today's Progress",
			weekProgress: 'This Week',
			streak: 'Streak',
			totalEntries: 'Total Entries',
			noEntries: 'No entries yet',
			welcome: 'Welcome to Resolution Recap!',
			welcomeSubtitle: 'Track your progress and compete with friends',
			todaysActivity: "Today's Activity",
			noActivityYet: 'No activity yet today',
			getStarted: 'Use Quick Add below to get started!',
			tapToLog: 'tap to log today',
			allTime: 'All Time',
			thisMonth: 'This Month',
			thisWeek: 'This Week',
			today: 'Today',
			noActiveSeason: 'No active season. Ask an admin to set one up.',
			entries: 'entries',
			entry: 'entry',
			recentActivity: 'Recent Activity',
			noRecentEntries: 'No recent entries',
			person: 'Person',
			tapQuickAdd: 'Tap Quick Add',
			selectActivity: 'Select a person and activity type to log',
			buildStreaks: 'Build Streaks',
			logDaily: 'Log daily to build your 🔥 streak',
			reachGoals: 'Reach Goals',
			watchProgress: 'Watch your progress grow over time',
			needAdjust: 'Need to adjust the date or add notes? Use the',
			fullForm: 'full form',
		},
		
		stats: {
			leaderboard: 'Leaderboard',
			overview: 'Overview',
			goals: 'Goals',
			monthly: 'Monthly',
			streaks: 'Streaks',
			calendar: 'Calendar',
			insights: 'Insights',
			compare: 'Compare',
			total: 'Total',
			projected: 'Projected',
			pace: 'pace',
			dayOf: 'Day',
			previousSeasons: 'Previous Seasons',
			seeHowWeDid: 'See how we did in earlier years',
		},
		
		log: {
			season: 'Season',
			viewingPast: 'You are viewing season',
			backToActive: 'Back to current season',
			noSeason: 'There is no active season yet.',
			goalTitle: 'Your sporting goal for',
			goalIntro: 'How many times will you work out this year? Set your goal before logging.',
			goalUntil: 'You can change this up to and including',
			goalFixed: 'The first week is over, so your goal is final.',
			goalOnce: 'The first week is over: you can set your goal once, after that it is final.',
			changeGoal: 'Change goal',
			saveGoal: 'Save',
			what: 'What?',
			sport: 'Which sport?',
			when: 'When?',
			photo: 'Photo proof (required)',
			addPhoto: 'Take or choose a photo',
			changePhoto: 'Choose another photo',
			photoFailed: 'This photo could not be read. Try another one.',
			submit: 'Log it',
			saved: 'Logged!',
			savedOffline: 'Saved on this device. It will be sent once you are online.',
			saveFailed: 'Saving failed. Please try again.',
			waiting: 'waiting to be sent',
			mine: 'Your entries',
			delete: 'Delete',
			confirmDelete: 'Delete this entry?',
			logout: 'Log out',
			switchLanguage: 'Nederlands',
			languageFlag: '🇬🇧',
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
			other: 'Other',
		},
		
		achievements: {
			title: 'Achievements',
			unlocked: 'Unlocked',
			locked: 'Locked',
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
		
		time: {
			today: 'Today',
			yesterday: 'Yesterday',
			thisWeek: 'This Week',
			thisMonth: 'This Month',
			days: 'days',
			weeks: 'weeks',
			months: 'months',
		},
		
		days: {
			sunday: 'Sunday',
			monday: 'Monday',
			tuesday: 'Tuesday',
			wednesday: 'Wednesday',
			thursday: 'Thursday',
			friday: 'Friday',
			saturday: 'Saturday',
		},
		
		months: {
			january: 'January',
			february: 'February',
			march: 'March',
			april: 'April',
			may: 'May',
			june: 'June',
			july: 'July',
			august: 'August',
			september: 'September',
			october: 'October',
			november: 'November',
			december: 'December',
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
			home: 'Home',
			stats: 'Statistieken',
			add: 'Toevoegen',
			settings: 'Instellingen',
			history: 'Geschiedenis',
			countries: 'Landen',
		},
		
		dashboard: {
			title: 'Dashboard',
			quickAdd: 'Snel Toevoegen',
			todayProgress: 'Voortgang Vandaag',
			weekProgress: 'Deze Week',
			streak: 'Reeks',
			totalEntries: 'Totaal Entries',
			noEntries: 'Nog geen entries',
			welcome: 'Welkom bij Voornemens Recap!',
			welcomeSubtitle: 'Volg je voortgang en strijd met vrienden',
			todaysActivity: 'Activiteit Vandaag',
			noActivityYet: 'Nog geen activiteit vandaag',
			getStarted: 'Gebruik Snel Toevoegen hieronder om te beginnen!',
			tapToLog: 'tik om vandaag te loggen',
			allTime: 'Altijd',
			thisMonth: 'Deze Maand',
			thisWeek: 'Deze Week',
			today: 'Vandaag',
			noActiveSeason: 'Geen actief seizoen. Vraag een admin om er een aan te maken.',
			entries: 'entries',
			entry: 'entry',
			recentActivity: 'Recente Activiteit',
			noRecentEntries: 'Geen recente entries',
			person: 'Persoon',
			tapQuickAdd: 'Tik Snel Toevoegen',
			selectActivity: 'Selecteer een persoon en activiteit om te loggen',
			buildStreaks: 'Bouw Reeksen',
			logDaily: 'Log dagelijks om je 🔥 reeks te bouwen',
			reachGoals: 'Bereik Doelen',
			watchProgress: 'Bekijk hoe je voortgang groeit',
			needAdjust: 'Datum aanpassen of notities toevoegen? Gebruik het',
			fullForm: 'volledige formulier',
		},
		
		stats: {
			leaderboard: 'Ranglijst',
			overview: 'Overzicht',
			goals: 'Doelen',
			monthly: 'Maandelijks',
			streaks: 'Reeksen',
			calendar: 'Kalender',
			insights: 'Inzichten',
			compare: 'Vergelijken',
			total: 'Totaal',
			projected: 'Verwacht',
			pace: 'tempo',
			dayOf: 'Dag',
			previousSeasons: 'Vorige Seizoenen',
			seeHowWeDid: 'Bekijk hoe we het deden in eerdere jaren',
		},
		
		log: {
			season: 'Seizoen',
			viewingPast: 'Je bekijkt seizoen',
			backToActive: 'Terug naar huidig seizoen',
			noSeason: 'Er is nog geen actief seizoen.',
			goalTitle: 'Jouw sportdoel voor',
			goalIntro: 'Hoe vaak ga je dit jaar sporten? Stel eerst je doel in, daarna kun je loggen.',
			goalUntil: 'Je kunt dit wijzigen tot en met',
			goalFixed: 'De eerste week is voorbij, dus je doel staat vast.',
			goalOnce: 'De eerste week is voorbij: je kunt je doel één keer instellen, daarna staat het vast.',
			changeGoal: 'Doel wijzigen',
			saveGoal: 'Opslaan',
			what: 'Wat?',
			sport: 'Welke sport?',
			when: 'Wanneer?',
			photo: 'Fotobewijs (verplicht)',
			addPhoto: 'Maak of kies een foto',
			changePhoto: 'Andere foto kiezen',
			photoFailed: 'Deze foto kan niet worden gelezen. Probeer een andere.',
			submit: 'Loggen',
			saved: 'Gelogd!',
			savedOffline: 'Bewaard op dit apparaat. Wordt verstuurd zodra je online bent.',
			saveFailed: 'Opslaan is niet gelukt. Probeer het opnieuw.',
			waiting: 'wacht op verzending',
			mine: 'Jouw logs',
			delete: 'Verwijderen',
			confirmDelete: 'Deze log verwijderen?',
			logout: 'Uitloggen',
			switchLanguage: 'English',
			languageFlag: '🇳🇱',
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
			sledding: 'Rodeling',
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
			paddleboarding: 'Padelboarden',
			other: 'Anders',
		},
		
		achievements: {
			title: 'Prestaties',
			unlocked: 'Behaald',
			locked: 'Vergrendeld',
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
		
		time: {
			today: 'Vandaag',
			yesterday: 'Gisteren',
			thisWeek: 'Deze Week',
			thisMonth: 'Deze Maand',
			days: 'dagen',
			weeks: 'weken',
			months: 'maanden',
		},
		
		days: {
			sunday: 'Zondag',
			monday: 'Maandag',
			tuesday: 'Dinsdag',
			wednesday: 'Woensdag',
			thursday: 'Donderdag',
			friday: 'Vrijdag',
			saturday: 'Zaterdag',
		},
		
		months: {
			january: 'Januari',
			february: 'Februari',
			march: 'Maart',
			april: 'April',
			may: 'Mei',
			june: 'Juni',
			july: 'Juli',
			august: 'Augustus',
			september: 'September',
			october: 'Oktober',
			november: 'November',
			december: 'December',
		},
	},
};

// Get translation for current locale
export function t(locale: Locale): Translations {
	return translations[locale];
}

// Metric object interface for translation
export interface MetricWithTranslation {
	name: string;
	name_nl?: string | null;
}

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

// Translate using a metric object directly
export function translateMetricObj(metric: MetricWithTranslation, locale: Locale): string {
	return translateMetric(metric.name, locale, metric.name_nl);
}

// Format number with locale-specific formatting
export function formatNumber(num: number, locale: Locale): string {
	return num.toLocaleString(locale === 'nl' ? 'nl-NL' : 'en-US');
}

// Format date with locale-specific formatting
export function formatDate(date: Date, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
	return date.toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-US', options);
}
