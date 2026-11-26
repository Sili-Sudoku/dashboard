/**
 * The single description of the HTTP API. Add a route here in the same change that adds it to the Go server.
 * `npm run contract` turns this into contract/openapi.yaml. The web client types follow it by hand (src/api/types.ts).
 */
type Obj = Record<string, unknown>;

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Obj) => ({ "application/json": { schema } });
const body = (schema: Obj, required = true) => ({ required, content: json(schema) });
const ok = (description: string, schema?: Obj) => ({ description, ...(schema ? { content: json(schema) } : {}) });
const err = (description: string) => ({ description, content: json(ref("Error")) });
const param = (
    name: string,
    where: "path" | "query" | "header",
    schema: Obj = { type: "string" },
    required = where === "path",
) => ({
    name,
    in: where,
    required,
    schema,
});

const csrf = param("X-Requested-With", "header", { const: "sudoku" }, true);
const authed = { security: [{ session: [] }] };

const text = (maxLength: number, extra: Obj = {}) => ({ type: "string", maxLength, ...extra });

export const openapi: Obj = {
    openapi: "3.1.0",
    info: {
        title: "Sili Sudoku API",
        version: "0.1.0",
        description:
            "Optional backend. The web app solves, authors and imports without it. The browser calls it on the same " +
            "origin under /api, so a path here is /v1/... and the reverse proxy strips /api. " +
            "Every POST, PUT, PATCH and DELETE needs the X-Requested-With: sudoku header (CSRF protection). " +
            "All text fields are plain text.",
    },
    servers: [{ url: "/api" }],
    components: {
        securitySchemes: { session: { type: "apiKey", in: "cookie", name: "session" } },
        schemas: {
            Error: {
                type: "object",
                required: ["error"],
                properties: {
                    error: { type: "string", description: "Short message for people." },
                    code: { type: "string", description: "Stable code for programs, for example username_taken." },
                },
            },
            Username: { type: "string", pattern: "^[A-Za-z0-9_]{3,24}$" },
            User: {
                type: "object",
                required: ["username", "bio", "createdAt", "isAdmin"],
                properties: {
                    username: ref("Username"),
                    bio: { type: "string", maxLength: 500, description: "Plain text." },
                    email: { type: "string", description: "Only in your own account. Not verified." },
                    createdAt: { type: "string", format: "date-time" },
                    isAdmin: { type: "boolean" },
                },
            },
            Profile: {
                type: "object",
                required: ["username", "bio", "createdAt", "followers", "following", "followed", "me"],
                properties: {
                    username: ref("Username"),
                    bio: { type: "string", maxLength: 500, description: "Plain text. Never render it as HTML." },
                    createdAt: { type: "string", format: "date-time" },
                    followers: { type: "integer" },
                    following: { type: "integer" },
                    followed: { type: "boolean", description: "You follow this creator." },
                    me: { type: "boolean", description: "This is you." },
                },
            },
            Verdict: {
                type: "object",
                required: ["valid", "solutions"],
                description: "The result of the validate-puzzle tool.",
                properties: {
                    valid: { type: "boolean" },
                    solutions: { enum: ["none", "one", "many", "unknown"] },
                    errors: { type: "array", items: { type: "string" } },
                },
            },
            PuzzleStatus: { enum: ["pending", "published", "rejected"] },
            SudokuPadData: {
                type: "object",
                required: ["data"],
                properties: { data: { type: "string", description: "The scl data, as sudokupad.app gave it." } },
            },
            PublishResult: {
                type: "object",
                required: ["id", "status"],
                properties: {
                    id: { type: "string" },
                    status: ref("PuzzleStatus"),
                    deleteToken: { type: "string", description: "Shown once, and only to a signed-out publisher." },
                },
            },
            PuzzleSummary: {
                type: "object",
                description: "What a list shows. All text is plain text.",
                properties: {
                    id: { type: "string" },
                    title: { type: "string" },
                    author: { type: "string", description: "Author credit from the puzzle metadata." },
                    source: { type: "string", description: "Source link from the puzzle metadata. Shown as text." },
                    difficulty: { type: "string" },
                    tags: { type: "array", items: { type: "string" } },
                    variants: { type: "array", items: { type: "string" }, description: "Definitions the puzzle uses." },
                    owner: { type: ["string", "null"], description: "Username of the owner, or null." },
                    createdAt: { type: "string", format: "date-time" },
                    ratingCount: { type: "integer", description: "How many people gave stars." },
                    rating: { type: "number", description: "Mean stars, 1 decimal. 0 when there are no votes." },
                    difficultyCount: { type: "integer" },
                    feltDifficulty: { type: "number", description: "Mean felt difficulty 1 to 5, 1 decimal. 0 when none." },
                },
                required: ["id", "title", "tags", "variants", "owner", "createdAt", "ratingCount", "rating", "difficultyCount", "feltDifficulty"],
            },
            RatingSummary: {
                type: "object",
                required: ["ratingCount", "rating", "difficultyCount", "feltDifficulty", "mine"],
                properties: {
                    ratingCount: { type: "integer" },
                    rating: { type: "number" },
                    difficultyCount: { type: "integer" },
                    feltDifficulty: { type: "number" },
                    mine: {
                        type: ["object", "null"],
                        description: "The signed-in user's own rating. 0 means not given.",
                        properties: { stars: { type: "integer" }, difficulty: { type: "integer" } },
                    },
                },
            },
            Comment: {
                type: "object",
                required: ["id", "author", "text", "createdAt", "mine"],
                properties: {
                    id: { type: "integer" },
                    author: { type: ["string", "null"], description: "Username, or null if the account is gone." },
                    text: { type: "string", maxLength: 2000, description: "Plain text. Never render it as HTML." },
                    createdAt: { type: "string", format: "date-time" },
                    mine: { type: "boolean" },
                },
            },
            HistoryEntry: {
                type: "object",
                required: ["puzzleId", "title", "seconds", "solvedAt", "updatedAt"],
                properties: {
                    puzzleId: { type: "string", description: "A bundled puzzle id or a published puzzle id." },
                    title: { type: ["string", "null"], description: "Only for a published puzzle that still exists." },
                    seconds: { type: ["integer", "null"], description: "The best solve time." },
                    solvedAt: { type: ["string", "null"], format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            PuzzleResponse: {
                type: "object",
                required: ["id", "status"],
                properties: {
                    id: { type: "string" },
                    status: ref("PuzzleStatus"),
                    verdict: ref("Verdict"),
                    puzzle: {
                        $ref: "puzzle-definition.schema.json",
                        description: "Only when published, or for the owner.",
                    },
                },
            },
        },
    },
    paths: {
        "/healthz": { get: { operationId: "health", responses: { 204: ok("The API is up.") } } },
        "/v1/sudokupad": {
            get: {
                operationId: "fetchSudokuPad",
                summary:
                    "Read a puzzle from a short sudokupad.app link for the browser, which cannot (no CORS headers). " +
                    "Limited per client address and for everybody together.",
                parameters: [
                    param("id", "query", { type: "string", pattern: "^[A-Za-z0-9_-]{4,40}(/[A-Za-z0-9_-]{2,40})?$" }, true),
                ],
                responses: {
                    200: ok("The puzzle data.", ref("SudokuPadData")),
                    400: err("Not a SudokuPad puzzle id (code bad_id)."),
                    404: err("sudokupad.app has no puzzle for this id (code not_found)."),
                    429: err("Too many imports from this address (code rate_limited) or from everybody (code busy)."),
                    502: err("sudokupad.app cannot be read right now (code upstream)."),
                },
            },
        },
        "/v1/accounts": {
            post: {
                operationId: "signUp",
                summary: "Sign up. Also signs in: the response sets the session cookie.",
                parameters: [csrf],
                requestBody: body({
                    type: "object",
                    required: ["username", "password"],
                    properties: {
                        username: ref("Username"),
                        password: { type: "string", minLength: 10, maxLength: 200 },
                        email: text(254, { description: "Optional. Not verified." }),
                    },
                }),
                responses: {
                    201: ok("Account created.", {
                        type: "object",
                        required: ["user"],
                        properties: { user: ref("User") },
                    }),
                    400: err(
                        "Invalid username, password or email (code invalid_username, weak_password, invalid_email).",
                    ),
                    409: err("Username taken (code username_taken)."),
                    429: err("Too many attempts (code rate_limited)."),
                },
            },
        },
        "/v1/sessions": {
            post: {
                operationId: "logIn",
                parameters: [csrf],
                requestBody: body({
                    type: "object",
                    required: ["username", "password"],
                    properties: { username: { type: "string" }, password: { type: "string" } },
                }),
                responses: {
                    200: ok("Signed in. Sets the session cookie.", {
                        type: "object",
                        required: ["user"],
                        properties: { user: ref("User") },
                    }),
                    401: err("Wrong username or password (code bad_credentials). The message is the same for both."),
                    429: err("Too many attempts (code rate_limited)."),
                },
            },
        },
        "/v1/sessions/current": {
            delete: {
                operationId: "logOut",
                ...authed,
                parameters: [csrf],
                responses: { 204: ok("Signed out. The cookie is cleared.") },
            },
        },
        "/v1/me": {
            patch: {
                operationId: "patchMe",
                summary: "Change your public bio.",
                ...authed,
                parameters: [csrf],
                requestBody: body({ type: "object", properties: { bio: { type: "string", maxLength: 500 } } }),
                responses: {
                    200: ok("The updated user.", {
                        type: "object",
                        required: ["user"],
                        properties: { user: ref("User") },
                    }),
                    400: err("Over 500 characters (code invalid_bio)."),
                    401: err("Not signed in."),
                },
            },
            get: {
                operationId: "getMe",
                ...authed,
                responses: {
                    200: ok("The signed-in user.", {
                        type: "object",
                        required: ["user"],
                        properties: { user: ref("User") },
                    }),
                    401: err("Not signed in (code unauthenticated)."),
                },
            },
            delete: {
                operationId: "deleteMe",
                summary: "Delete the account, its sessions and the data tied to it.",
                ...authed,
                parameters: [csrf],
                requestBody: body({
                    type: "object",
                    required: ["password", "puzzles"],
                    properties: {
                        password: { type: "string" },
                        puzzles: {
                            enum: ["keep", "delete"],
                            description:
                                "What happens to your published puzzles: keep them without an owner, or delete them.",
                        },
                    },
                }),
                responses: {
                    204: ok("Deleted."),
                    401: err("Not signed in, or wrong password."),
                    400: err("puzzles missing or not keep|delete."),
                },
            },
        },
        "/v1/puzzles": {
            get: {
                operationId: "listPuzzles",
                summary: "Published puzzles, newest first. Puzzles with 3 reports are left out until an admin reviews them.",
                parameters: [
                    param("author", "query", { type: "string" }, false),
                    param("tag", "query", { type: "string" }, false),
                    param("variant", "query", { type: "string" }, false),
                    param("difficulty", "query", { type: "string" }, false),
                    param("sort", "query", { enum: ["newest", "top"] }, false),
                    param("limit", "query", { type: "integer", minimum: 1, maximum: 50, default: 20 }, false),
                    param("cursor", "query", { type: "string" }, false),
                ],
                responses: {
                    200: ok("A page.", {
                        type: "object",
                        required: ["items", "nextCursor"],
                        properties: {
                            items: { type: "array", items: ref("PuzzleSummary") },
                            nextCursor: { type: "string", description: "Empty at the end." },
                        },
                    }),
                    400: err("Bad limit, cursor or sort."),
                },
            },
            post: {
                operationId: "publishPuzzle",
                summary: "Publish a puzzle. It is stored as pending and checked in the background.",
                parameters: [csrf],
                requestBody: body({ $ref: "puzzle-definition.schema.json" }),
                responses: {
                    202: ok("Accepted as pending.", ref("PublishResult")),
                    400: err("Not JSON, or a text field is too long or the source is not an https link (code invalid_puzzle)."),
                    413: err("Over 256 KiB."),
                    429: err("Too many attempts (code rate_limited)."),
                },
            },
        },
        "/v1/puzzles/{id}": {
            get: {
                operationId: "getPuzzle",
                parameters: [param("id", "path")],
                responses: { 200: ok("The puzzle, or its status.", ref("PuzzleResponse")), 404: err("Not found.") },
            },
            delete: {
                operationId: "deletePuzzle",
                summary: "Delete a puzzle as its owner (session) or with the delete token.",
                parameters: [param("id", "path"), csrf, param("X-Delete-Token", "header", { type: "string" }, false)],
                responses: {
                    204: ok("Deleted."),
                    403: err("Not the owner and no valid token."),
                    404: err("Not found."),
                },
            },
        },
        "/v1/puzzles/{id}/owner": {
            put: {
                operationId: "claimPuzzle",
                summary: "Attach a puzzle that was published signed out to your account. The delete token is the proof.",
                ...authed,
                parameters: [param("id", "path"), csrf, param("X-Delete-Token", "header", { type: "string" }, true)],
                responses: {
                    204: ok("Claimed, or already yours."),
                    401: err("Not signed in."),
                    403: err("Wrong token."),
                    404: err("Not found."),
                    409: err("Someone else owns it (code already_owned)."),
                },
            },
        },
        "/v1/puzzles/{id}/report": {
            post: {
                operationId: "reportPuzzle",
                summary: "Report a puzzle. One report per user. Three reports hide it from lists.",
                ...authed,
                parameters: [param("id", "path"), csrf],
                responses: { 204: ok("Reported."), 401: err("Not signed in."), 404: err("Not found.") },
            },
        },
        "/v1/puzzles/{id}/ratings": {
            get: {
                operationId: "getRatings",
                parameters: [param("id", "path")],
                responses: { 200: ok("Totals, and your own rating when signed in.", ref("RatingSummary")), 404: err("Not found.") },
            },
            put: {
                operationId: "putRating",
                summary: "Set your rating. stars and difficulty are 0 (not given) or 1 to 5. Both 0 removes it.",
                ...authed,
                parameters: [param("id", "path"), csrf],
                requestBody: body({
                    type: "object",
                    properties: { stars: { type: "integer", minimum: 0, maximum: 5 }, difficulty: { type: "integer", minimum: 0, maximum: 5 } },
                }),
                responses: {
                    200: ok("New totals.", ref("RatingSummary")),
                    400: err("Out of range."),
                    401: err("Not signed in."),
                    403: err("Your own puzzle (code own_puzzle)."),
                    404: err("Not found."),
                },
            },
        },
        "/v1/puzzles/{id}/comments": {
            get: {
                operationId: "listComments",
                summary: "Comments, newest first. Comments with 3 reports are left out until an admin reviews them.",
                parameters: [
                    param("id", "path"),
                    param("limit", "query", { type: "integer", minimum: 1, maximum: 50, default: 20 }, false),
                    param("cursor", "query", { type: "string" }, false),
                ],
                responses: {
                    200: ok("A page.", {
                        type: "object",
                        required: ["items", "nextCursor"],
                        properties: { items: { type: "array", items: ref("Comment") }, nextCursor: { type: "string" } },
                    }),
                    400: err("Bad limit or cursor."),
                    404: err("Not found."),
                },
            },
            post: {
                operationId: "postComment",
                ...authed,
                parameters: [param("id", "path"), csrf],
                requestBody: body({ type: "object", required: ["text"], properties: { text: { type: "string", maxLength: 2000 } } }),
                responses: {
                    201: ok("Created.", ref("Comment")),
                    400: err("Empty or over 2000 characters."),
                    401: err("Not signed in."),
                    404: err("Not found."),
                    429: err("Too many comments (code rate_limited)."),
                },
            },
        },
        "/v1/puzzles/{id}/stats": {
            get: {
                operationId: "getSolveStats",
                summary: "How many people solved the puzzle and the median time, from users who sync their history.",
                parameters: [param("id", "path")],
                responses: {
                    200: ok("Stats.", {
                        type: "object",
                        required: ["solves", "medianSeconds"],
                        properties: { solves: { type: "integer" }, medianSeconds: { type: ["integer", "null"] } },
                    }),
                    404: err("Not found."),
                },
            },
        },
        "/v1/me/history": {
            get: {
                operationId: "listHistory",
                summary: "Your synced solve history, most recently changed first. Only exists if you turned sync on.",
                ...authed,
                parameters: [
                    param("limit", "query", { type: "integer", minimum: 1, maximum: 50, default: 20 }, false),
                    param("cursor", "query", { type: "string" }, false),
                ],
                responses: {
                    200: ok("A page.", {
                        type: "object",
                        required: ["items", "nextCursor"],
                        properties: { items: { type: "array", items: ref("HistoryEntry") }, nextCursor: { type: "string" } },
                    }),
                    400: err("Bad limit or cursor."),
                    401: err("Not signed in."),
                },
            },
            delete: {
                operationId: "deleteHistory",
                summary: "Delete all of your synced history.",
                ...authed,
                parameters: [csrf],
                responses: { 204: ok("Deleted."), 401: err("Not signed in.") },
            },
        },
        "/v1/me/history/{puzzleId}": {
            put: {
                operationId: "putHistory",
                summary: "Merge one solve into your history. The lower time wins. Safe to repeat.",
                ...authed,
                parameters: [param("puzzleId", "path"), csrf],
                requestBody: body({
                    type: "object",
                    properties: {
                        seconds: { type: ["integer", "null"], minimum: 1, maximum: 8640000 },
                        solvedAt: { type: ["string", "null"], format: "date-time" },
                    },
                }),
                responses: {
                    200: ok("The merged entry.", ref("HistoryEntry")),
                    400: err("Bad id, time or date."),
                    401: err("Not signed in."),
                    409: err("History is full: 5000 puzzles (code history_full)."),
                },
            },
        },
        "/v1/users/{name}": {
            get: {
                operationId: "getProfile",
                summary: "A creator's public profile. List their puzzles with GET /v1/puzzles?author=name.",
                parameters: [param("name", "path")],
                responses: { 200: ok("The profile.", ref("Profile")), 404: err("No such user.") },
            },
        },
        "/v1/users/{name}/follow": {
            post: {
                operationId: "follow",
                summary: "Follow a creator. Safe to repeat.",
                ...authed,
                parameters: [param("name", "path"), csrf],
                responses: {
                    204: ok("Following."),
                    400: err("Yourself (code self_follow)."),
                    401: err("Not signed in."),
                    404: err("No such user."),
                    409: err("You follow 500 creators already (code follow_limit)."),
                },
            },
            delete: {
                operationId: "unfollow",
                ...authed,
                parameters: [param("name", "path"), csrf],
                responses: { 204: ok("Not following."), 401: err("Not signed in."), 404: err("No such user.") },
            },
        },
        "/v1/me/following": {
            get: {
                operationId: "listFollowing",
                summary: "The creators you follow, newest first (at most 500).",
                ...authed,
                responses: {
                    200: ok("The creators.", {
                        type: "object",
                        required: ["items"],
                        properties: {
                            items: {
                                type: "array",
                                items: { type: "object", required: ["username"], properties: { username: ref("Username") } },
                            },
                        },
                    }),
                    401: err("Not signed in."),
                },
            },
        },
        "/v1/me/feed": {
            get: {
                operationId: "getFeed",
                summary: "Puzzles of the creators you follow, newest first.",
                ...authed,
                parameters: [
                    param("limit", "query", { type: "integer", minimum: 1, maximum: 50, default: 20 }, false),
                    param("cursor", "query", { type: "string" }, false),
                ],
                responses: {
                    200: ok("A page.", {
                        type: "object",
                        required: ["items", "nextCursor"],
                        properties: { items: { type: "array", items: ref("PuzzleSummary") }, nextCursor: { type: "string" } },
                    }),
                    400: err("Bad limit or cursor."),
                    401: err("Not signed in."),
                },
            },
        },
        "/v1/comments/{id}": {
            delete: {
                operationId: "deleteComment",
                summary: "Delete your own comment. An admin may delete any.",
                ...authed,
                parameters: [param("id", "path"), csrf],
                responses: { 204: ok("Deleted."), 401: err("Not signed in."), 403: err("Not yours."), 404: err("Not found.") },
            },
        },
        "/v1/comments/{id}/report": {
            post: {
                operationId: "reportComment",
                summary: "Report a comment. One report per user, not your own. Three reports hide it.",
                ...authed,
                parameters: [param("id", "path"), csrf],
                responses: { 204: ok("Reported."), 401: err("Not signed in."), 403: err("Your own comment."), 404: err("Not found.") },
            },
        },
    },
};
