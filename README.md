# SalahNow

SalahNow is a prayer app I built for my CSC 450 capstone. It shows the five daily prayer times for where you are, reminds you before each prayer, and checks in after to ask if you prayed. You can log your prayers, set a daily goal, and keep track of your streak. Everything stays on your phone, so there's no account and nothing gets sent to a server.

If you want to see how the code works, check out [CODE_GUIDE.md](CODE_GUIDE.md).

## What you need

- Node.js (the LTS version) from nodejs.org
- The free Expo Go app on your phone
- A free Expo account from expo.dev/signup
- Your phone and computer on the same Wi-Fi

You don't need any API keys or passwords to run it.

## How to run it

```
git clone <repo link>
cd <repo folder>
npm install
npx expo login
npx expo start
```

Then scan the QR code with your phone camera (iPhone) or with Expo Go (Android). Make sure you're logged into Expo Go with the same account. The first time it opens, it'll walk you through a quick setup and ask to send you notifications.

## How to run the tests

```
npm test
```

There are 64 tests, and they don't need a phone. They check the prayer times (including cities way up north), reminders, streaks, saving and deleting data, the notification buttons, bad or sneaky input, and how fast things run. To see every test by name, run `npx jest --verbose`.

## What it can do

- Quick setup the first time you open it
- Shows today's prayer times with a countdown to the next one
- Lets you mark each prayer as prayed or missed, but only once that prayer has started
- Reminds you before each prayer, from 5 to 30 minutes ahead
- Checks in after each prayer, and you can tap Prayed or Missed right on the notification
- Plans your reminders 6 days ahead, and reminds you to open the app before they run out
- Daily goal from 1 to 5 prayers, plus a streak and a 14 day history
- A welcome back message if you've been away for a few days
- Settings for your city, calculation method, Asr time, reminder timing, and which prayers get reminders
- A button to delete all your data
- Works in places way up north (like Norway in the summer), where the sun barely sets

## How the code is set up

- **App.tsx** handles what's on screen, like the tabs and the setup screen
- **src/hooks** holds the main logic that connects everything
- **src/logic** has the prayer times, streaks, reminder planning, and input checking
- **src/services** talks to the phone for saving data, notifications, and location
- **src/screens** has the setup, Home, History, and Settings screens
- **\_\_tests\_\_** has the automated tests

## What I used

- React Native and Expo with TypeScript
- adhan for calculating prayer times
- expo-location for your location
- expo-notifications for reminders and check-ins
- AsyncStorage for saving data on the phone
- Jest for testing

## Privacy and security

- No account, no server, and no API keys in the code
- Your location is rounded to about 1 km and never leaves your phone
- Everything you type and everything the app loads gets checked first
- If something goes wrong, the app shows a message instead of crashing
- You can delete all your data anytime from Settings
