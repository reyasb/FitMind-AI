# FitMind AI — Firestore Security Specification (Phase 1)

## 1. Security Model & Isolation Strategy
- **Default Deny**: `match /{document=**} { allow read, write: if false; }`
- **Verified Identity**: Every read and write mandates `request.auth != null && request.auth.token.email_verified == true`.
- **Strict UID Isolation**: Every collection and subcollection lives under `/users/{userId}`. Access requires `request.auth.uid == userId` AND (for subcollection `get`/`list`) `resource.data.userId == request.auth.uid`.
- **No Directory Listing**: `/users/{userId}` sets `allow list: if false;` so no user can enumerate other accounts.
- **No Privilege Escalation**: No `role` or `isAdmin` field exists in user-writable schemas; `data.keys().hasOnly(...)` blocks any injected fields.

## 2. Schema & Field Ownership Matrix
| Collection | Create | Read (`get` / `list`) | Update | Delete | Key Invariants |
|---|---|---|---|---|---|
| `/users/{userId}` | Owner only | `get`: Owner, `list`: Denied | Owner only, `uid` & `createdAt` immutable, `updatedAt == request.time` | Owner only | Native `profile` & `fitnessProfile` maps, `fitnessGoal` enum/empty, `onboardingCompleted` bool, `onboardingStep` int `0..5`, `weekPlan` list `<= 7`. |
| `/users/{userId}/workouts/{workoutId}` | Owner only | Owner + `resource.data.userId == uid` | Denied (append-only) | Owner only | `id == workoutId`, `userId == userId`, bounded strings/numbers, `muscleGroups` (`<= 12` strings), `personalRecords` (`<= 20` strings), `createdAt == request.time`. |
| `/users/{userId}/nutritionLogs/{logId}` | Owner only | Owner + `resource.data.userId == uid` | Owner only, `id`/`userId`/`date`/`createdAt` immutable | Owner only | `slot in ['Breakfast','Lunch','Dinner','Snacks']`, bounded macros & strings, `updatedAt == request.time`. |
| `/users/{userId}/weightHistory/{entryId}` | Owner only | Owner + `resource.data.userId == uid` | Denied (append-only) | Owner only | `weightKg` `(15, 400]`, `createdAt == request.time`. |
| `/users/{userId}/measurements/{measurementId}` | Owner only | Owner + `resource.data.userId == uid` | Denied (append-only) | Owner only | 6 body measurements bounded, `weightKg` `(15, 400]`, `createdAt == request.time`. |
| `/users/{userId}/healthLogs/{logId}` | Owner only | Owner + `resource.data.userId == uid` | Owner only, `id`/`userId`/`createdAt` immutable | Owner only | Native bounded lists: `waterEntries` (`<= 40` maps), `sleepEntries` (`<= 30` maps), `weeklySteps` (`== 7` maps). |
| `/users/{userId}/habits/{habitId}` | Owner only | Owner + `resource.data.userId == uid` | Owner only, `id`/`userId`/`createdAt` immutable | Owner only | `weekHistory` list of 7 booleans, bounded `streakDays` & strings. |

## 3. Threat Vectors Covered ("Dirty Dozen" Red Team Checklist)
1. **Unauthenticated read/write** on `/users/{uid}` or any subcollection → Denied.
2. **Unverified email read/write** (`email_verified == false`) → Denied.
3. **Cross-user access** (User B reading/writing `/users/userA/...`) → Denied.
4. **User directory enumeration** (`list /users`) → Denied.
5. **UID spoofing in payload** (`request.resource.data.userId != request.auth.uid`) → Denied.
6. **Extra/injected fields** (`role: 'admin'`, `isPro: true`, arbitrary keys) → Denied via `keys().hasOnly(...)`.
7. **Timestamp forgery** (`createdAt` or `updatedAt != request.time`) → Denied.
8. **Immutable field mutation** (`uid`, `userId`, `createdAt` changed on update) → Denied.
9. **Oversized strings or arrays** (`title` > 140 chars, `weekPlan` > 7 items, `waterEntries` > 40 items) → Denied.
10. **Invalid enum values** (`slot: 'Midnight'`, `fitnessGoal: 'Superhuman'`) → Denied.
11. **Malformed array elements** (`muscleGroups: [123]`, `weekHistory: ['true']`) → Denied via array element guards.
12. **Illegal document IDs** (path traversal or control characters) → Denied via `isValidId`.
