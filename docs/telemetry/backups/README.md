# Art Trainer backups

Art Trainer stores practice data in browser storage. Use **Settings → Export backup** to download a versioned JSON backup, then review the file and move or copy it into this directory if you want a repository copy. Keep an additional copy outside the repository.

The browser download does not write directly into this folder and does not commit anything to Git. You choose the download location and any later Git changes. Drawing and a resumable active prompt are excluded by default; enable **Include drawing and resumable active prompt** before export to include them. A backup request timestamp records the request only; Art Trainer cannot confirm the final download location or disk write.

Recovery exports are diagnostic files that preserve allowlisted raw browser values. They are not ordinary import backups and should be handled as sensitive local data. Do not commit them without reviewing their contents.

No personal backup is committed with the application. This directory is reserved for copies the user has reviewed and deliberately added.
