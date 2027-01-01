// Shared by server and browser.

/** How long a photo stays in the feed. After that it is in the album. */
export const FEED_DAYS = 7;

export const REACTIONS = ['🔥', '💪', '👏', '😂'] as const;

export const MAX_CAPTION = 80;

export const MAX_REPLY = 200;

/** Under one photo */
export const MAX_REPLIES_PER_PERSON = 30;

/** Photos per entry. More would not fit in one request, see BODY_SIZE_LIMIT in the Dockerfile. */
export const MAX_PHOTOS = 5;

/** Photos in a set such as New Year's Eve. They are sent one by one. */
export const MAX_SET_PHOTOS = 400;
export const MAX_SET_TITLE = 60;
export const MAX_SET_TEXT = 1000;

/** With this many votes against it, an entry no longer counts. */
export const VOTES_NEEDED = 3;
