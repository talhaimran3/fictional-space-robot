
23505 -> 409 Conflict (Unique constraint violation, e.g., duplicate email or slug).

23503 -> 400 Bad Request (Foreign key violation, e.g., assigning a branch to a non-existent tenant).

22P02 -> 400 Bad Request (Invalid data type, e.g., bad UUID string).
<!-- instructions to udpate or commit changes to repository to main branch -->

git add .
git  commit -m "did few edits"
git push origin mobile-app

unset GITHUB_TOKEN
unset GH_TOKEN
gh auth setup-git 

gh auth switch --hostname github.com --user talhaimran3
gh auth setup-git




cd /workspaces/codespaces-blank/fictional-space-robot

git pull --ff-only origin main3
git pull --rebase origin mobile-app


node --input-type=module -e '
import { sendEmail } from "./src/services/emailService.js";

await sendEmail({
  to: "talhaimran.cce@gmail.com",
  subject: "Plannr SMTP Test",
  html: "<h2>Email service working</h2><p>Test notification.</p>"
});
'