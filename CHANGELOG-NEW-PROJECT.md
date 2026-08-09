# New Firebase Project Update

## Changed from the previous package
1. Project ID changed from `call-10a1d` to `call-4ae64`.
2. Auth domain changed to `call-4ae64.firebaseapp.com`.
3. Storage bucket changed to `call-4ae64.firebasestorage.app`.
4. Admin account changed to the verified Firebase Auth email `onelook@mail.com`.
5. Firestore and Storage security rules now recognize that admin email.
6. Cloud Functions admin checks now recognize that admin email.
7. Added `trackVisitor` Cloud Function for authenticated page-hit tracking.
8. Admin dashboard now shows Active Users, Visitors, Total Hits and Unique Hashed IPs.
9. Raw public IP addresses are not stored; a SHA-256 hash is stored instead.
10. Existing calling, assignment, reporting, CSV/PDF download and 50 MB upload behavior is preserved.

## Screenshot-grounded details
- Project ID: `call-4ae64`
- Project number: `1068729058538`
- Auth account shown: `onelook@mail.com`

The screenshot does not provide a sufficiently clear UID for safe transcription, so the package intentionally does not guess it.
