# larynx

An interactive 3D larynx for teaching: an endoscopic view of the mucosa with the laryngeal skeleton underneath, animated together.

Open `index.html` (or the GitHub Pages site) to:

- look through the endoscope, around the outside, or at a midsagittal cut
- run quiet breathing, sniff, phonation and pitch-glide maneuvers, or drive the vocal folds and cricothyroid tilt by hand
- show the cartilages through the mucosa from inside the endoscope view
- open the normally collapsed esophageal inlet and look down the esophagus

The mucosa comes from a CT of a widely distended larynx; the thyroid, cricoid and arytenoids come from a CT with well-ossified cartilages, registered into it. Some parts are modeled rather than segmented (the anterior cricoid arch, the vocal processes, the arytenoid apices and the esophagus); the "How this was built" panel on the page explains each step.

`seg/` holds a review page showing the source CT with the cartilage labels.

Everything runs in the browser with no build step; the meshes are stored as base64 text files next to the page, so it needs to be served (GitHub Pages, or any local web server) rather than opened as a file.
