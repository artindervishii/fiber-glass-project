// App entry. The background task definitions load first so they exist when Android starts the app
// without a screen (a notification button pressed while the app was killed, a background sync).
import './src/offline/backgroundTasks';
import 'expo-router/entry';
