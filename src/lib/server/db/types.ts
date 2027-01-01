// Type definitions
export interface Season {
	id: number;
	year: number;
	name: string;
	is_active: number;
	created_at: string;
}

export interface Person {
	id: number;
	name: string;
	emoji: string;
	photo: string | null;
	is_active: number;
	/** May manage the group */
	is_manager: number;
	created_at: string;
}

export interface Metric {
	id: number;
	name: string;
	name_nl: string | null;
	emoji: string;
	is_active: number;
	created_at: string;
}

export interface Entry {
	id: number;
	season_id: number;
	person_id: number;
	metric_id: number;
	entry_date: string;
	notes: string | null;
	tags: string | null;
	photo: string | null;
	proof_status: ProofStatus | null;
	proof_note: string | null;
	/** The text that was put on the photo, for the notification and the alt text */
	caption: string | null;
	/** 1 when the photo may appear in the feed. Photos from before the feed existed stay private. */
	shared: number;
	deleted_at: string | null;
	created_at: string;
}

export type ProofStatus = 'ok' | 'rejected';

export interface EntryWithNames extends Entry {
	person_name: string;
	person_emoji: string;
	metric_name: string;
}

export interface EntryAudit {
	id: number;
	entry_id: number;
	action: 'create' | 'update' | 'delete' | 'undelete';
	old_values: string | null;
	new_values: string | null;
	performed_by: 'tracker' | 'admin';
	performed_by_person_id: number | null;
	performed_at: string;
}
