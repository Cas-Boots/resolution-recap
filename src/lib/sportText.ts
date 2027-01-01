import { translations } from '#lib/i18n.ts';
import { allSports } from '#lib/sports.ts';

/** Other words that say which sport it was, besides its Dutch and English name */
const WORDS: Record<string, string> = {
	running: 'hardgelopen|gerend|rennen|ran|run|parkrun|marathon|halve marathon|intervaltraining',
	cycling: 'gefietst|fiets|fietstocht|wielrennen|racefiets|spinning|bike ride|cycled',
	'mountain-biking': 'mtb|mountainbike|gemountainbiket',
	hiking: 'gewandeld|wandeling|wandeltocht|hike|hiked',
	'kick-scooter': 'gestept|steptocht',
	swimming: 'gezwommen|zwembad|baantjes|swim|swam',
	rowing: 'geroeid|roeimachine',
	paddleboarding: 'gesupt',
	kayaking: 'kajak|gekajakt|kano|kanoën',
	gym: 'sportschool|krachttraining|gewichten|legday|leg day|bench|benchpress|squats|deadlift|deadlifts|gegymd',
	physio: 'fysiotherapie|fysiotherapeut',
	tennis: 'getennist',
	padel: 'gepadeld|padellen',
	badminton: 'gebadmintond|badmintonnen',
	squash: 'gesquasht|squashen',
	'table-tennis': 'pingpong|ping pong|tafeltennissen|getafeltennist',
	football: 'gevoetbald|voetballen|soccer|zaalvoetbal',
	basketball: 'basketballen|gebasketbald',
	hockey: 'gehockeyd|hockeyen',
	volleyball: 'gevolleybald|volleyballen|beachvolleybal|beachvolleyball',
	korfball: 'gekorfbald|korfballen',
	climbing: 'geklommen|klimhal|climb|climbed',
	bouldering: 'geboulderd|boulder|boulderhal',
	skiing: 'geskied|ski|skipiste',
	'indoor-skiing': 'indoor skiën|indoor skiing',
	snowboarding: 'gesnowboard|snowboard',
	'ice-skating': 'schaatsen|geschaatst|schaatsbaan|ijsbaan|ice skate',
	'road-skating': 'geskeelerd|skeelers|inlineskaten|inline skating|rollerskates',
	sledding: 'gerodeld|slee|sleeën',
	boxing: 'gebokst|kickboksen|kickboxing|bokstraining',
	'martial-arts': 'vechtsport|judo|karate|taekwondo|jiujitsu|jiu jitsu',
	golf: 'golf|gegolft|driving range',
	dance: 'gedanst|dansles|dancing|danced'
};

/** Only small letters and digits, one space between words and around it. "Gepadelt" is the same as "gepadeld". */
const plain = (text: string) => ` ${text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(ge[a-z]{2,}?)(?:dt|d|t)\b/g, '$1d').trim()} `;

/** The sport somebody wrote on a photo, or null when it says none or more than one. */
export function sportInText(text: string): string | null {
	let rest = plain(text);
	if (!rest.trim()) return null;
	const words = allSports()
		.filter((s) => s.value !== 'other' && !s.pending)
		.flatMap((s) => [s.value, s.englishLabel, translations.nl.sports[s.translationKey] ?? '', ...(WORDS[s.value]?.split('|') ?? [])].map((word) => ({ sport: s.value, word: plain(word.replace(/ \(.*\)$/, '')) })))
		.filter((w) => w.word.trim())
		// "Indoor skiing" before "skiing"
		.sort((a, b) => b.word.length - a.word.length);
	const found = new Set<string>();
	for (const { sport, word } of words) {
		if (!rest.includes(word)) continue;
		found.add(sport);
		rest = rest.replaceAll(word, ' | ');
	}
	return found.size === 1 ? [...found][0] : null;
}
