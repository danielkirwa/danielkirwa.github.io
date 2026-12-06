# Portfolio setup

This folder is a complete website. It works straight away with the content in `content.json`.
Connecting Firebase turns on the admin panel (`admin.html`) so you can edit everything online and read contact-form messages.

## 1. Put it on GitHub Pages

1. In your `danielkirwa.github.io` repository, upload everything in this folder to the **root** of the repo
   (`index.html`, `admin.html`, `content.json`, `firestore.rules`, the `assets` folder). Your old project folders can stay where they are.
2. Commit. After a minute the site is live at **https://danielkirwa.github.io**.

Your old portfolio in the `danielkirwa/` folder keeps working at `/danielkirwa/` until you delete it.

## 2. Connect Firebase (the backend)

You can reuse the Firebase project from your old site or create a new one at https://console.firebase.google.com.

1. **Add a web app:** Project settings > General > Your apps > Web (`</>`). Copy the `firebaseConfig` values into `assets/js/firebase-config.js`.
2. **Turn on login:** Authentication > Sign-in method > enable **Email/Password**. Then Authentication > Users > **Add user** with your email and a strong password. Copy that user's **UID**.
3. **Allow your site's domain:** Authentication > Settings > Authorized domains > add `danielkirwa.github.io`.
4. **Create the database:** Firestore Database > Create database (production mode, any nearby region).
5. **Set the security rules:** Firestore > Rules. Paste the contents of `firestore.rules`, replace `YOUR_ADMIN_UID` with your UID, and click **Publish**.
6. Commit the updated `firebase-config.js`. The config values are safe to be public; the rules are what protect your data.

## 3. Using the admin panel

1. Open **https://danielkirwa.github.io/admin.html** and sign in.
2. Edit any section, then click **Publish changes**. The live site updates immediately.
3. The first time you publish, everything in `content.json` gets copied to Firestore. After that, Firestore is the source of truth.
4. **Messages** shows what visitors sent through the contact form.
5. **Export JSON** downloads a backup of all your content.

### Images

Upload new images to `assets/img/` on GitHub, then type the path (for example `assets/img/my-project.jpg`) in the image field.
Any public image URL works too.

### CV download button

Upload your CV PDF to Google Drive, set sharing to "Anyone with the link", and paste the link into **Profile > CV download link**.
The "Download CV" button appears once that's filled in.
