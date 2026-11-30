/**
 * `index.ts` loads the background task definitions before the router. When Android starts the app
 * only for a task there is no screen, so that import must not pull in routes or UI components.
 */

jest.mock('@/components', () => {
  throw new Error('@/components was loaded by the background entry');
});
jest.mock('expo-router', () => {
  throw new Error('expo-router was loaded by the background entry');
});
jest.mock('@/features/attendance/HomeScreen', () => {
  throw new Error('HomeScreen was loaded by the background entry');
});
jest.mock('@/features/notifications', () => {
  throw new Error('@/features/notifications was loaded by the background entry');
});
jest.mock('@/features/profile/api', () => {
  throw new Error('@/features/profile/api was loaded by the background entry');
});

const mockDefineTask = jest.fn();
jest.mock('expo-task-manager', () => ({
  isTaskDefined: () => false,
  defineTask: (...args: unknown[]) => mockDefineTask(...args),
}));
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  BackgroundTaskStatus: { Available: 2 },
  getStatusAsync: jest.fn(),
  registerTaskAsync: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  registerTaskAsync: jest.fn(),
  getLastNotificationResponse: () => null,
  AndroidImportance: { LOW: 2, HIGH: 4 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
}));

describe('background entry', () => {
  it('defines both tasks without loading screens or components', () => {
    jest.isolateModules(() => {
      // The module under test is loaded inside the isolated registry on purpose.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('../backgroundTasks');
    });
    expect(mockDefineTask.mock.calls.map((call) => call[0])).toEqual([
      'attendance-background-sync',
      'attendance-notification-action',
    ]);
  });
});
