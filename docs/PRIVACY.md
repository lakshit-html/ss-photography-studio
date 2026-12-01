# VowLens Biometric Privacy & Data Deletion Policy

## Guest Selfie Handling

- Guest selfies submitted on `/event/[id]` are processed **exclusively in volatile server memory** using ONNX Runtime (`YuNet` + `SFace`).
- Selfies are **never written to disk**, **never uploaded to Google Drive**, and **never stored in database logs**.
- Guests must explicitly accept the biometric privacy consent checkbox when enabled by the studio.

## Stored Event Embeddings

- Event photos indexed by the studio store mathematical 128-dimensional facial descriptor vectors (`FaceEmbedding`) scoped strictly to `(studioId, eventId, photoId)`.
- Guest browser sessions receive an HttpOnly signed cookie (`vowlens_guest_session`) containing only the matched `photoIds` for that specific event and expiring automatically after 6 hours.

## Deletion & Removal Controls

- **Pause Access**: Studios can temporarily disable a wedding gallery QR link from **Events** or **QR Posters** without deleting files.
- **Delete Individual Photo**: Deleting a photo in **Photos** removes local previews/thumbnails, deletes linked Google Drive objects (when configured), and cascade-deletes associated `FaceEmbedding` rows.
- **Delete Event**: Archiving or deleting an event removes its guest access configuration and associated descriptors cleanly.
