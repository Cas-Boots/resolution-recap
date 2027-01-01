import { crc32 } from 'node:zlib';

export interface ZipFile {
	name: string;
	/** YYYY-MM-DD */
	date: string;
	read: () => Buffer | null;
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8_NAMES = 0x0800;

/** Streams a zip file by file, so only one photo is in memory at a time. JPEGs don't shrink further, so they are stored as they are. */
export function zipStream(files: ZipFile[]): ReadableStream<Uint8Array> {
	const central: Buffer[] = [];
	let offset = 0;
	let next = 0;

	return new ReadableStream({
		pull(controller) {
			while (next < files.length) {
				const file = files[next++];
				const data = file.read();
				if (!data) continue; // lost photo: leave it out

				const name = Buffer.from(file.name);
				const [year, month, day] = file.date.split('-').map(Number);
				// The part that the local and the central header share
				const shared = Buffer.alloc(26);
				shared.writeUInt16LE(20, 0);
				shared.writeUInt16LE(UTF8_NAMES, 2);
				shared.writeUInt16LE(12 << 11, 6); // noon
				shared.writeUInt16LE(((year - 1980) << 9) | (month << 5) | day, 8);
				shared.writeUInt32LE(crc32(data), 10);
				shared.writeUInt32LE(data.length, 14);
				shared.writeUInt32LE(data.length, 18);
				shared.writeUInt16LE(name.length, 22);

				const local = Buffer.alloc(4);
				local.writeUInt32LE(LOCAL);
				const entry = Buffer.alloc(6);
				entry.writeUInt32LE(CENTRAL);
				entry.writeUInt16LE(20, 4);
				const tail = Buffer.alloc(14);
				tail.writeUInt32LE(offset, 10);
				central.push(entry, shared, tail, name);

				const chunk = Buffer.concat([local, shared, name, data]);
				offset += chunk.length;
				controller.enqueue(chunk);
				return;
			}

			const directory = Buffer.concat(central);
			const end = Buffer.alloc(22);
			end.writeUInt32LE(END);
			end.writeUInt16LE(central.length / 4, 8);
			end.writeUInt16LE(central.length / 4, 10);
			end.writeUInt32LE(directory.length, 12);
			end.writeUInt32LE(offset, 16);
			controller.enqueue(Buffer.concat([directory, end]));
			controller.close();
		}
	});
}
