# Family Expense Manager: setup guide (iPhone 13 Pro Max)

## Install (once, about 10 minutes)
The app needs a free web address (https) before iPhone can install it. GitHub Pages is one free option.
Only the app's code goes online. Your expenses are never uploaded.

1. Save the zip to the Files app and tap it once to unzip it.
2. In Safari, sign in or sign up at github.com. Create a new **public** repository named `expenses`.
   (If buttons are missing, use the page menu > Request Desktop Website.)
3. On the empty repository page tap **uploading an existing file**, choose ALL the unzipped files, then **Commit changes**.
4. Open the repository's **Settings > Pages**. Source: **Deploy from a branch**, branch **main**, folder **/ (root)**, Save.
5. Wait a few minutes, then open `https://YOUR-USERNAME.github.io/expenses/` in Safari.
6. Tap **Share > Add to Home Screen** (keep "Open as Web App" on if shown), then **Add**.
7. From now on open it ONLY from the home screen icon. Safari and the icon keep separate data.

## Updating
Upload the new files to the SAME web address, replacing the old ones. Save a backup first. Then open the app online, close it fully and open it again.

## Voice entry
Tap **+ Add**, then either:
- **Most reliable (English):** tap the text box, tap the microphone on the iPhone keyboard, speak, then **Fill the form from this text**.
- **App mic button:** tap **Tap and speak**. iOS 27 has a known fault where this can stop hearing after the first use. If so, use the keyboard mic, or close and reopen the app.

Say for example: "Yesterday 2500 rupees petrol by debit card" or "5 December school fee 15000 EasyPaisa".
Always check the form before tapping Save.

**Urdu on iPhone:** Apple dictation does not list Urdu, so expect both the Urdu button and the Apple keyboard mic to fail for Urdu.
The app does understand Urdu text, such as: کل 500 روپے دوائی نقد
To speak Urdu, you need a third-party keyboard with Urdu voice typing that writes into the text box.
Gboard is worth trying, but its Urdu voice typing on iPhone is not confirmed. Such keyboards may send your audio to their servers.

## 10 PM reminder (set this up yourself)
A web app without a server cannot notify you while it is closed.
- Open **Reminders**, create "Record today's expenses", set today's date, time 10:00 PM, Repeat **Daily**.
- Or try **Settings > Add 10 PM reminder to Calendar** (or the included .ics file). iPhone does not always offer to add it.
The app also shows a notice if you open it after 10 PM with nothing recorded that day.

## Storage and backups
- Data is stored inside the app on this iPhone only. No account, no cloud sync, no other devices.
- It survives closing the app and restarting the phone, and works offline after the first load.
- It can be LOST if you delete the home screen icon, clear website data, reset or lose the phone, or if iOS removes it.
  Do not count on an iPhone or iCloud backup to restore it.
- **Every week:** Settings > Save backup > Save to Files > iCloud Drive. To recover, use Restore and pick that file.
- Excel exports are reports. They cannot be restored into the app; only the .json backup can.
- Backups and exports are not encrypted. There is no passcode inside the app.
- Changing the web address (new username or repository name) starts an empty app. Back up first, then restore.
