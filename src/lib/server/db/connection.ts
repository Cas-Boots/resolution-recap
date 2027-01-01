import { SPORTS } from '$lib/sports';
import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { loadCustomSports } from './customSportsCache';
import { initializeSchema } from './schema';
import { assignBoardGameKeeper, seedDatabase, startSeason2027 } from './seed';

// Check if we're in build phase - don't initialize DB during build
// Only check npm_lifecycle_event which is set during npm run build
const isBuildPhase = process.env.npm_lifecycle_event === 'build';

// Lazy database initialization - only create when first accessed at runtime
let _db: DatabaseType | null = null;

let _initError: Error | null = null;

function getDb(): DatabaseType {
	if (_initError) throw _initError;
	if (_db) return _db;
	
	if (isBuildPhase) {
		_initError = new Error('Database should not be accessed during build phase');
		throw _initError;
	}

	try {
		const dbPath = process.env.DB_PATH || './data/resolution-recap.db';
		console.log('🗄️  Initializing database at:', dbPath);
		
		const dbDir = path.dirname(dbPath);
		if (!fs.existsSync(dbDir)) {
			console.log('📁 Creating data directory:', dbDir);
			fs.mkdirSync(dbDir, { recursive: true });
		}

		_db = new Database(dbPath);

		// Enable WAL mode for better concurrent access
		_db.pragma('journal_mode = WAL');
		_db.pragma('foreign_keys = ON');
		_db.pragma('synchronous = NORMAL');
		_db.pragma('busy_timeout = 5000');

		// Initialize schema
		initializeSchema(_db);
		
		// Seed data if needed
		seedDatabase(_db, dbPath);
		startSeason2027(_db);
		assignBoardGameKeeper(_db);
		// Somebody may have typed a sport that is on the fixed list by now; its entries already have the right tag
		const forget = _db.prepare('DELETE FROM custom_sports WHERE value = ?');
		for (const sport of SPORTS) forget.run(sport.value);
		loadCustomSports(_db);
		
		console.log('✅ Database initialized successfully');

		return _db;
	} catch (error) {
		console.error('❌ Database initialization failed:', error);
		_initError = error as Error;
		throw error;
	}
}

// Export a proxy that lazily initializes the database
export const db = new Proxy({} as DatabaseType, {
	get(_, prop) {
		const database = getDb();
		const value = (database as any)[prop];
		if (typeof value === 'function') {
			return value.bind(database);
		}
		return value;
	}
});
