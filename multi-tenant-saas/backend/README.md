Devise an option to select an organization to a person from people page people forum


git add .
git  commit -m "did few edits"
git push origin mobile-app

git add .
git  commit -m "did few edits"
git push origin main3


unset GITHUB_TOKEN
unset GH_TOKEN
gh auth setup-git 

gh auth switch --hostname github.com --user talhaimran3
gh auth setup-git




cd /workspaces/codespaces-blank/fictional-space-robot

git pull --ff-only origin main3
git pull --rebase origin mobile-app

git pull --rebase origin main3

node --input-type=module -e '
import { sendEmail } from "./src/services/emailService.js";

await sendEmail({
  to: "talhaimran.cce@gmail.com",
  subject: "Plannr SMTP Test",
  html: "<h2>Email service working</h2><p>Test notification.</p>"
});
'