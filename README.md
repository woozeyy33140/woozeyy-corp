# NewBornHorizon

Private guild management site. Plain HTML, CSS and JavaScript, no build step.

All data is stored in Supabase and needs a login. Access rights are enforced by the database, not by these pages.

This repository is public: never commit player names, email addresses, secret keys or SQL scripts.

After changing a CSS or JavaScript file, raise the `?v=` number in `index.html` and `chambre.html`. Add any new page or script to the list in `sw.js`.
