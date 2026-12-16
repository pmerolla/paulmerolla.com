# paulmerolla.com

Personal website. Plain HTML + CSS, no build step.

- `site/` – everything that gets published.
- Every push to `main` deploys `site/` to GitHub Pages via `.github/workflows/deploy.yml` (takes about a minute).

For a local preview, run `python3 -m http.server --bind 127.0.0.1 -d site 8000`, then open [Home](http://127.0.0.1:8000/) or [Projects](http://127.0.0.1:8000/projects/).

## Adding a project

1. Put the article and its media in `site/projects/<slug>/`, with `index.html` as the entry point.
2. Add a new `<article class="project-entry">` at the top of the list in `site/projects/index.html`. Use the Watch Life entry as a template and omit the `watch-cover` class to show the full image at every size.
3. Update the single **Latest project** teaser in `site/index.html` to feature the new project.
