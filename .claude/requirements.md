# Project Requirements — fiberglass-aa
Now I am providing you with the actual project requirements.
We are building a complete workforce management system for fiberglass-aa, a company specializing in fiber optic installation, trenching, underground telecommunications infrastructure, and construction.
This project will eventually consist of three main applications:

1. Employee mobile application for iOS and Android.
2. Web-based administration dashboard.
3. Public corporate website.

However, for now, I want us to focus exclusively on the following:

* Building the complete React Native mobile application.
* Building the complete Java Spring Boot backend.
* Connecting the mobile application to the actual backend.
* Testing and verifying all implemented functionality.

The mobile application design has already been created by us using the connected MCP design platform.
The administration dashboard and public website designs are not ready yet. I will create and provide those later.
Do not implement the administration dashboard or public website at this stage. However, the backend must be designed appropriately so that both the mobile application and future administration dashboard can communicate with the same backend.
My priority is actual implementation, working functionality, professional code quality, visual accuracy, and efficient execution.
I do not want us to spend unnecessary time creating extensive documentation, architectural reports, diagrams, or other deliverables that do not directly contribute to building the application.
1. Existing mobile application design — IMPORTANT
We have just created the complete mobile application design using the connected MCP design tools.
Before doing anything related to the mobile implementation, I want you to access the design we have just created through the connected MCP platform.
Read, inspect, and understand the actual design.
Do not create a new design.
Do not generate a generic mobile application based only on the written requirements.
Do not interpret the design differently simply because another approach might be easier to implement.
The existing design is the source of truth for the mobile application's visual appearance and user experience.
Use the MCP tools to inspect:

* All existing design frames.
* All application screens.
* Screen dimensions.
* Component structures.
* Navigation.
* Typography.
* Font sizes and weights.
* Colors.
* Backgrounds.
* Borders.
* Corner radiuses.
* Shadows.
* Icons.
* Images and assets.
* Padding and spacing.
* Button dimensions and positions.
* Cards.
* Input fields.
* Bottom navigation.
* Dialogs and bottom sheets.
* Light and dark themes.
* Loading states.
* Empty states.
* Error states.
* Offline states.
* Screen interactions.
* All available user flows.

Retrieve or export relevant design assets using the available MCP capabilities where necessary.
I want the React Native application to look as close as reasonably possible to the design we have already created.
The design implementation should be highly accurate, including small visual details.
Do not use approximate layouts when the actual design information is available.
Do not replace professionally designed components with generic React Native components that look different.
Do not change the established visual identity.
Before delegating mobile implementation tasks, make sure every responsible Claude Code session receives access to the relevant design frames, screenshots, assets, colors, typography, and component specifications.
Do not assume that separate sessions automatically have access to the design context of the orchestration session.
If necessary, export the relevant design frames and assets into an appropriate location in the repository so that all implementation sessions can access them.
The final application should not consist of static screenshots or images of the design. Every screen must be implemented using real, reusable, responsive React Native components with actual functionality.
The application should adapt properly to different iPhone and Android screen sizes while preserving the original design.
After implementation, use an emulator or simulator wherever available to compare the actual implemented screens against the original design.
If there are visual differences, fix them.
If the design is missing an important functional state, such as an API error or loading state, create that state consistently with the existing design system without unnecessarily redesigning other screens.
If you cannot access the existing design through MCP, explicitly inform me. Do not silently create a replacement design.
2. Technology stack
Mobile application
Use React Native with TypeScript to build a cross-platform mobile application for iOS and Android.
Use Expo as the preferred development framework, provided that it properly supports all our requirements.
Evaluate and select appropriate technologies for:

* Expo and Expo Router.
* Navigation.
* State management.
* API communication.
* Server-state management and caching.
* Secure authentication.
* Secure token storage.
* Local database and offline persistence.
* GPS and location services.
* Biometric authentication.
* Push notifications.
* Camera and photo library access.
* Document uploads.
* Internationalization.
* Light and dark themes.
* Form handling.
* Validation.
* Automated testing.

Consider established solutions such as:

* Expo Router.
* TanStack Query.
* Zustand, where global state is actually needed.
* Expo SecureStore.
* Expo SQLite.
* Expo Location.
* Expo LocalAuthentication.
* Expo Notifications.
* React Hook Form.
* Zod.
* i18next.

These are suggested technologies. Evaluate whether they are appropriate and compatible with the chosen Expo version before using them.
Do not introduce unnecessary dependencies or use multiple libraries that solve the same problem.
Use stable, compatible, production-ready technologies.
Backend
Use Java with Spring Boot.
The preferred backend stack is:

* Java 25 LTS, if compatible with the selected Spring Boot version and dependencies.
* Spring Boot.
* Spring Web.
* Spring Security.
* Spring Data JPA.
* Hibernate.
* PostgreSQL.
* JWT-based authentication.
* Bean Validation.
* Spring Boot Actuator.
* OpenAPI and Swagger.
* Gradle or Maven.
* JUnit 5.
* Mockito.
* Testcontainers where useful.
* Docker.
* Docker Compose.

Select the appropriate stable and compatible versions.
Do not select experimental, milestone, or snapshot dependencies unnecessarily.
Use Flyway only as a lightweight mechanism for managing database schema changes safely.
Because this is a new project with an empty database, there is no need for complex database migration strategies.
Create the necessary initial schema and straightforward versioned migrations as the database evolves.
Do not spend excessive time on migration planning, migration documentation, migration frameworks, or unnecessary database abstractions.
The main goal is to prevent database schema inconsistencies between development environments and protect existing data when the application is eventually deployed to production.
3. Repository structure
The repository is currently empty, so we have the opportunity to establish a clean project structure from the beginning.
I suggest using a monorepo similar to:

```
fiber-glass-project/
├── mobile/
├── backend/
├── infrastructure/
├── docker-compose.yml
├── .gitignore
└── README.md
```

The future applications will eventually be added as:

```
├── web-admin/
└── website/
```

Do not create or scaffold the future web applications yet.
You may improve the repository structure if you identify a better approach.
The mobile application and backend must remain independently buildable, testable, maintainable, and deployable.
Establish the initial project structure and shared configurations before delegating parallel implementation tasks.
Since the repository currently has no commits, create the necessary initial foundation commit after I approve the execution plan so that separate sessions can work in isolated Git branches or worktrees.
Avoid unnecessary folder structures, configuration files, and architectural abstractions.
Keep the project clean, practical, and easy to understand.
4. Mobile application functionality
The mobile application is exclusively for employees of fiberglass-aa.
There is no public registration.
Employee accounts will be created and managed by authorized administrators.
Implement every screen and functionality represented in the existing mobile application design.
The following requirements describe the expected business functionality.
Authentication
Implement:

* Login using employee ID or email and password.
* Secure backend authentication.
* Access and refresh tokens.
* Secure token storage.
* Persistent login sessions.
* Automatic token refresh.
* Biometric authentication using Face ID or fingerprint where supported.
* Logout.
* Expired session handling.
* Invalid credentials handling.
* Password visibility toggle.
* Account recovery or administrator-assisted password reset.
* Language selection.

Users should not be required to log in again every time they close and reopen the application.
Biometric authentication should provide secure access to an existing authenticated session rather than replace actual backend authentication.
Authentication must work correctly across application restarts, token expiration, network interruptions, and logout.
Follow the exact authentication screen design we have already created.
Home and time tracking
The Home screen is the most important screen of the application.
Employees will interact with this screen several times every working day.
It must be extremely intuitive, reliable, fast, and visually consistent with the provided design.
Employees must be able to:

* Start work.
* Stop work.
* Start a break.
* End a break.
* Resume work.
* Take multiple breaks during a working session.
* View their current working status.
* View a live working timer.
* View accumulated working hours.
* View accumulated break duration.
* View their work start time.
* View their assigned project or job site.
* View daily and weekly working-hour summaries.

Implement all relevant Home screen states:

* Not working.
* Starting work.
* Currently working.
* Starting a break.
* Currently on break.
* Resuming work.
* Stopping work.
* Work completed.
* Offline.
* Synchronization pending.
* Synchronization successful.
* GPS permission denied.
* GPS location unavailable.

When an employee starts or stops working, capture:

* Employee identity.
* GPS latitude and longitude.
* GPS accuracy, where available.
* Address, where available.
* Event timestamp.
* Associated project or job site, where applicable.

The application must clearly communicate the location capture and attendance status to the employee.
Do not implement continuous employee location tracking.
Location should only be captured when required for relevant attendance events, such as starting or stopping work.
Reverse geocoding or map availability should not unnecessarily block attendance recording when valid GPS coordinates are available.
The application must handle:

* GPS permission denied.
* GPS temporarily unavailable.
* Weak GPS signal.
* Weak internet connection.
* No internet connection.
* Application backgrounding.
* Application termination.
* Device restart.

The working timer must remain accurate even when the employee closes and reopens the application.
Do not rely exclusively on an incrementing frontend timer.
Persist the relevant attendance timestamps and derive the displayed working duration from actual recorded events.
The backend must validate working-session state transitions and prevent invalid operations, duplicate attendance events, overlapping working sessions, and invalid break records.
For example:

* An employee cannot start work twice simultaneously.
* An employee cannot start a break without an active working session.
* An employee cannot start another break while already on a break.
* An employee cannot resume work without an active break.
* An employee cannot stop an already completed working session.

Handle these situations gracefully in both the frontend and backend.
Working hours
Employees must be able to view:

* Daily working hours.
* Weekly working hours.
* Monthly working hours.
* Contracted working hours.
* Actual working hours.
* Total break duration.
* Overtime.
* Missing working hours.
* Individual working-session details.
* Clock-in and clock-out information.
* Attendance locations.

Implement the weekly and monthly views according to the existing design.
Include navigation between weeks and months.
Display working days, weekends, approved leave, public holidays, incomplete entries, and missing clock-outs appropriately.
The backend should be responsible for authoritative working-hour calculations.
Do not implement separate and potentially inconsistent calculation logic in multiple applications.
The mobile application and future administration dashboard must receive consistent working-hour information from the backend.
Consider important situations such as:

* Multiple working sessions on the same day.
* Multiple breaks.
* Working overnight.
* Working across midnight.
* Overtime.
* Different working schedules.
* Public holidays.
* Time zones.
* Daylight saving time.
* Incomplete working sessions.

Do not hardcode an eight-hour working day or a forty-hour working week for every employee.
Working schedules and contracted hours must be configurable.
Time correction requests
Employees must be able to submit correction requests when:

* They forgot to start working.
* They forgot to stop working.
* Their recorded working hours are incorrect.
* Their recorded break duration is incorrect.

A correction request should contain:

* Relevant working date or session.
* Original recorded values.
* Requested corrected values.
* Reason for the correction.
* Submission timestamp.
* Approval status.
* Administrator response, where available.

Support appropriate request statuses:

* Pending.
* Approved.
* Rejected.
* Cancelled, where applicable.

Employees must not be allowed to directly modify previously recorded working hours without authorization.
An authorized administrator must be able to review and approve or reject correction requests through backend APIs.
Preserve original recorded information and maintain sufficient change history to understand what was corrected, when, why, and by whom.
After a correction is approved, working-hour summaries must reflect the corrected information.
The employee must receive the updated request status and an appropriate notification.
Leave management
Implement complete employee leave management functionality.
Employees must be able to:

* View annual leave entitlement.
* View remaining annual leave.
* View used annual leave.
* View approved upcoming leave.
* View pending leave requests.
* View previous leave requests.
* Create new leave requests.
* View individual request details.
* Cancel requests where permitted.

Support the following leave types:

* Annual leave.
* Sick leave.
* Unpaid leave.
* Other leave.

A leave request should support:

* Leave type.
* Start date.
* End date.
* Calculated number of working days.
* Optional employee notes.
* Supporting documents.
* Submission timestamp.
* Approval status.
* Administrator response.

For sick leave, employees should be able to upload a doctor's certificate using:

* Phone camera.
* Photo library.
* Document picker.

Implement proper upload progress, validation, preview, retry, and error handling.
The backend must securely store uploaded documents and control access to them.
Medical documents are sensitive information and must not be publicly accessible.
Leave calculations must take into consideration:

* Employee working schedules.
* Working days.
* Weekends.
* Public holidays.
* Existing approved leave.
* Available leave balances.
* Configurable company policies.

Prevent invalid requests, overlapping requests where prohibited, incorrect leave calculations, and unauthorized modifications.
Do not hardcode annual leave entitlement or country-specific employment rules.
Make the relevant business policies configurable.
The backend must support administrative approval and rejection of leave requests even though the administration dashboard does not exist yet.
When a leave request is approved, rejected, or cancelled, the leave balance must be updated correctly according to the configured business rules.
Notifications
Implement an in-app notification center.
Also implement push notification support using an appropriate React Native and Expo-compatible approach.
Employees should receive notifications for:

* Leave request approved.
* Leave request rejected.
* Time correction approved.
* Time correction rejected.
* Forgotten clock-out reminders.
* Company announcements.
* Relevant project or team updates.
* Important synchronization problems.

Support:

* Read and unread notifications.
* Unread notification count.
* Notification history.
* Mark as read.
* Mark all as read.
* Navigation to the relevant application screen.
* Device token registration.
* Notification permissions.

Handle the notification permission request appropriately.
Do not unnecessarily interrupt the employee immediately upon opening the application if there is a better moment to request permission.
Sensitive employee or medical information must not be exposed through push notification previews.
Where production push notifications require external credentials or platform configuration, implement everything that can be implemented locally and clearly identify the remaining configuration.
Profile and settings
Employees must be able to view:

* Full name.
* Employee ID.
* Email.
* Job role.
* Assigned team.
* Assigned supervisor.
* Contracted weekly working hours.
* Relevant company information.

Include the following settings according to the existing design:

* Application language.
* Light mode.
* Dark mode.
* System appearance.
* Biometric authentication.
* Notification preferences.
* Help and support.
* Application version.
* Logout.

Persist user preferences correctly.
The selected language and appearance must remain consistent after restarting the application.
Employees should not be able to modify company-managed employment information unless explicitly permitted.
5. Offline-first functionality — CRITICAL REQUIREMENT
Offline functionality is one of the most important requirements of this application.
The employees work outdoors, at construction sites, and in locations where internet connectivity may be weak or completely unavailable.
An employee must not lose their recorded working hours because of an internet connection problem.
The application should support essential attendance operations while offline, subject to the configured company attendance and location policies.
Implement:

* Persistent local storage.
* Offline clock-in.
* Offline clock-out.
* Offline break start.
* Offline break end.
* Local attendance-event storage.
* Pending synchronization queue.
* Automatic synchronization when connectivity returns and the operating system permits.
* Synchronization when the application is reopened.
* Synchronization when the application resumes.
* Retry mechanisms.
* Duplicate prevention.
* Conflict detection and resolution.
* Clear synchronization statuses.
* Recovery after application or device restart.

Use SQLite or another appropriate persistent local storage solution.
Do not store critical pending attendance events only in React state, memory, or non-persistent caches.
Attendance events should use unique client-generated event identifiers or another reliable idempotency mechanism.
The backend must be able to receive retried events without creating duplicate working sessions or duplicate break records.
Each attendance event should preserve its original occurrence timestamp.
Distinguish between:

* The time the event actually occurred.
* The time the event was received by the backend.
* The synchronization status of the event.

Do not incorrectly calculate working hours based on the time an offline event reaches the backend.
For example:
An employee starts work at 07:00 while offline, takes a break at 12:00, resumes at 12:30, and stops work at 15:30.
If the employee reconnects to the internet at 17:00, the backend must correctly process the original attendance events rather than treating 17:00 as the working time.
Carefully consider:

* Duplicate synchronization attempts.
* Out-of-order events.
* Partial synchronization.
* Invalid event sequences.
* Multiple devices.
* Conflicting working sessions.
* Expired access tokens.
* Device clock changes.
* Device restarts.
* Application crashes.
* Failed API requests.
* GPS unavailability.
* Previously synchronized events.

Do not silently discard important attendance data.
When automatic conflict resolution is unsafe, preserve the relevant information and provide an appropriate resolution mechanism.
Ensure unsynchronized attendance events belonging to one employee cannot be accessed or submitted by another employee using the same device.
The application must clearly communicate whether an attendance event is:

* Saved locally.
* Pending synchronization.
* Successfully synchronized.
* Failed and requires attention.

Use the offline and synchronization states represented in the existing design.
Do not show a misleading success message that suggests information has reached the backend when it has only been saved locally.
Do not promise unrestricted background execution on iOS or Android.
Implement the most reliable synchronization strategy possible within actual mobile operating-system limitations.
I want this functionality to be carefully designed, properly implemented, and thoroughly tested.
6. Backend architecture
Build a clean, modular, production-oriented Java Spring Boot backend.
My preference is a modular monolith rather than microservices.
This application does not need an unnecessarily complicated distributed architecture.
Use a feature-based package structure with clear separation of responsibilities.
Suggested backend modules:

* Authentication.
* Users.
* Roles and permissions.
* Employees.
* Teams.
* Projects and job sites.
* Attendance.
* Working sessions.
* Breaks.
* Working hours.
* Time corrections.
* Leave management.
* Notifications.
* Documents.
* Company settings.
* Audit history.

You may organize these modules differently if you identify a cleaner approach.
Within each feature, maintain appropriate separation between:

* REST controllers.
* Services.
* Entities.
* Repositories.
* Request DTOs.
* Response DTOs.
* Mappers.
* Validation.
* Business logic.

Follow modern Java and Spring Boot best practices.
Apply:

* SOLID principles.
* Clean Code principles.
* Separation of concerns.
* Appropriate dependency injection.
* Proper transaction management.
* Centralized exception handling.
* Consistent naming conventions.
* Structured logging.
* Appropriate input validation.
* Proper authorization checks.
* Appropriate database queries.

Do not expose JPA entities directly through REST APIs.
Use DTOs for API requests and responses.
Use appropriate mapping strategies without creating unnecessary complexity.
Avoid:

* Unnecessary microservices.
* Unnecessary messaging infrastructure.
* Unnecessary caching infrastructure.
* Excessively complicated design patterns.
* Overengineered abstractions.
* Generic frameworks built inside the project.
* Interfaces that provide no practical benefit.
* Duplicated business logic.
* Extremely large service classes.
* Unnecessary layers.

Choose the simplest architecture that properly satisfies the requirements and can be extended in the future.
I want professional code, but I do not want the project to become unnecessarily complicated.
7. Database
Use PostgreSQL as the primary relational database.
Design an appropriate database schema that supports the required functionality.
Consider entities and relationships for:

* Users.
* Employees.
* Roles.
* Permissions.
* Teams.
* Supervisors.
* Projects.
* Job sites.
* Employee assignments.
* Attendance events.
* Working sessions.
* Break records.
* Working schedules.
* Time correction requests.
* Leave requests.
* Leave balances.
* Public holidays.
* Documents.
* Notifications.
* Device registrations.
* Audit records.
* Company settings.
* Authentication refresh tokens.

Use appropriate:

* Primary keys.
* Foreign keys.
* Unique constraints.
* Indexes.
* Transaction boundaries.
* Data integrity constraints.
* Concurrency controls.
* Timestamp handling.
* Historical records.

Prevent inconsistent data at the database and application levels.
For critical attendance operations, consider concurrent requests and ensure that multiple simultaneous API requests cannot create inconsistent working-session states.
Use database indexes where they provide meaningful benefits.
Avoid premature optimization and unnecessary database complexity.
Use straightforward Flyway migrations to manage schema changes safely. Coordinate migrations centrally so parallel implementation sessions do not introduce conflicting migration versions.
Do not spend unnecessary time creating extensive database documentation, ER diagrams, or migration plans.
The actual implemented schema, entities, constraints, and migrations are what matter.
Store attendance timestamps consistently, preferably using UTC for actual instants, and apply the appropriate time zone when calculating working days or displaying dates.
Use calendar dates where appropriate for leave requests and public holidays.
Do not confuse timestamp-based attendance events with date-based leave information.
8. Security and authorization
Security must be considered from the beginning.
The system contains:

* Personal employee information.
* Authentication credentials.
* Working-hour records.
* GPS attendance locations.
* Medical certificates.
* Leave information.
* Company information.

Implement proper Spring Security-based authentication and authorization.
Prepare appropriate roles, including:

* Super Administrator.
* Administrator.
* HR Manager.
* Supervisor.
* Employee.
* Payroll or Accounting, where appropriate.

Not every role needs a dedicated frontend at this stage.
However, the backend must support the necessary authorization boundaries.
Employees should only be able to access their own authorized information.
Supervisors should only be able to access employees and records within their authorized teams or operational scope.
Medical documents must only be accessible to explicitly authorized users.
Implement appropriate protections for:

* Password hashing.
* JWT validation.
* Access token expiration.
* Refresh token rotation and revocation.
* Unauthorized access.
* Invalid authentication.
* Broken object-level authorization.
* Privilege escalation.
* Sensitive endpoint access.
* File upload validation.
* Request validation.
* Authentication abuse.
* Secrets management.
* Sensitive personal information.

Do not rely only on the frontend to enforce permissions.
Every protected backend operation must perform the appropriate authorization checks.
Do not expose sensitive information in API responses unnecessarily.
Do not store passwords, access tokens, refresh tokens, medical documents, or unnecessary personal information in application logs.
Do not hardcode production credentials or secrets.
Use appropriate environment variables and secure configuration mechanisms.
Uploaded medical certificates and other sensitive files must not be stored in publicly accessible directories.
Use a practical and secure storage approach that can be extended to production object storage later.
Consider relevant data-protection and privacy requirements, especially because the company operates in the European workforce environment.
Do not introduce continuous employee monitoring or unnecessary collection of personal data.
9. Future administration dashboard support
The administration dashboard design has not been created yet.
We are not implementing its frontend now.
However, the backend must be designed so that the future administration dashboard can support:

* Creating employee accounts.
* Updating employee information.
* Activating and deactivating employees.
* Managing teams.
* Managing supervisors.
* Managing projects.
* Managing job sites.
* Assigning employees to projects and teams.
* Viewing employee attendance statuses.
* Viewing recorded attendance locations.
* Viewing working sessions.
* Viewing daily, weekly, and monthly working hours.
* Reviewing and approving time corrections.
* Reviewing and approving leave requests.
* Managing employee leave balances.
* Managing contracted hours.
* Managing working schedules.
* Managing public holidays.
* Configuring break and overtime policies.
* Sending company announcements.
* Managing roles and permissions.
* Reviewing important change history.

Implement the essential administrative APIs that are required to make the current mobile application fully functional.
For example:
An administrator must be able to create an employee account through the backend API.
The employee must then be able to log in using the mobile application.
The employee must be able to submit a leave request.
An administrator must be able to approve or reject the request through the backend API.
The employee must receive the updated request status and notification in the mobile application.
The same principle applies to time correction requests, employee assignments, and other relevant features.
We should be able to test these administrative workflows using Swagger or an API client until the actual administration dashboard is implemented.
Do not build temporary administration frontend pages.
Do not implement advanced reporting, payroll systems, or unrelated administrative features before their actual requirements are available.
Prepare the necessary architectural foundations, but keep the current implementation focused.
10. REST API design and integration
Define consistent REST API conventions before parallel implementation begins.
Use:

* Versioned REST APIs.
* Consistent resource naming.
* Appropriate HTTP methods.
* Appropriate HTTP status codes.
* Proper request validation.
* Structured error responses.
* Pagination, sorting, and filtering where needed.
* Consistent timestamp formats.
* Consistent response models.

Use Spring-generated OpenAPI and Swagger so that backend endpoints can be inspected and tested easily.
Do not spend unnecessary time writing separate API documentation.
The backend and mobile implementation sessions must agree on API contracts before developing dependent functionality.
For example, both sessions should agree on:

* Endpoint paths.
* Request models.
* Response models.
* Authentication requirements.
* Validation rules.
* Error codes.
* Date and time formats.
* Attendance event identifiers.
* Synchronization behavior.

Use shared or generated TypeScript API types where this provides a practical benefit without introducing unnecessary complexity.
The mobile implementation may temporarily use mock responses while backend functionality is being developed in parallel.
However, the final mobile application must communicate with actual backend APIs.
Do not leave hardcoded fake data, mock success responses, simulated business logic, or unfinished API integrations in the final application.
Every screen that requires backend information must retrieve and display the actual information.
Ensure proper handling of:

* Loading.
* Empty responses.
* Validation errors.
* Unauthorized requests.
* Forbidden requests.
* Server errors.
* Network failures.
* Token expiration.
* Offline states.
* Retried requests.

Do not expose raw backend exception messages directly to mobile users.
Use meaningful, user-friendly, localized error messages.
11. React Native application architecture
Create a clean, maintainable, scalable React Native application.
Organize the application around features and reusable components.
Suggested areas:

* Authentication.
* Home.
* Attendance.
* Working Hours.
* Time Corrections.
* Leave.
* Notifications.
* Profile.
* Settings.
* Shared components.
* Design system.
* API services.
* Offline storage.
* Synchronization.
* Localization.
* Navigation.
* Hooks.
* Utilities.

Use an appropriate folder structure based on the selected React Native and Expo approach.
Separate presentation components from:

* Business logic.
* API communication.
* Local storage.
* Offline synchronization.
* Authentication logic.
* State management.

Create reusable components for elements that appear throughout the existing design.
Examples include:

* Buttons.
* Input fields.
* Status indicators.
* Attendance cards.
* Working timers.
* Navigation components.
* Date selectors.
* Request cards.
* Dialogs.
* Bottom sheets.
* Loading indicators.
* Empty states.
* Error banners.
* Synchronization indicators.

Extract colors, typography, spacing, component dimensions, shadows, and other visual properties from the existing MCP design.
Use these values consistently throughout the application.
Do not independently redefine colors, spacing, or typography in every screen.
Avoid:

* Extremely large components.
* Repeated UI implementations.
* Hardcoded design values everywhere.
* Hardcoded translated strings.
* Business logic inside presentation components.
* Unnecessary global state.
* Excessive dependencies.
* Unnecessary component wrappers.
* TypeScript `any` usage without justification.
* Unnecessary re-renders.
* Memory leaks.
* Unnecessary API requests.

Keep the application performant and responsive.
Employees will often use the application on ordinary mobile devices, in difficult outdoor conditions, and with limited connectivity.
The application must remain responsive and usable in these circumstances.
12. Design accuracy and user experience
I want particular attention paid to the quality of the actual mobile user interface.
The existing design was created to look professional, modern, industrial, clean, and appropriate for a real workforce management application.
Preserve that quality during implementation.
Pay attention to:

* Exact screen layouts.
* Proper visual hierarchy.
* Consistent typography.
* Correct font weights.
* Accurate colors.
* Proper padding.
* Accurate spacing.
* Correct button sizes.
* Proper icon sizes.
* Appropriate shadows.
* Consistent corner radiuses.
* Safe areas.
* Status bar appearance.
* Keyboard behavior.
* Bottom navigation.
* Screen transitions.
* Loading behavior.
* Scrolling behavior.
* Appropriate touch feedback.

The mobile application should not look like a basic developer-created interface.
It should look like the professional design we have already created.
Ensure that important actions, such as Start Work, Stop Work, Start Break, and Resume Work, are easy to identify and use.
Remember that the employees frequently work:

* Outdoors.
* In direct sunlight.
* With gloves.
* With weak internet connectivity.
* Under time pressure.

Common daily actions should require as few interactions as reasonably possible.
Keep the application simple and avoid adding unnecessary screens or functionality.
Use subtle, professional animations where appropriate.
Do not add distracting animations or visual effects that are not part of the original design.
13. Light mode and dark mode
Implement both light and dark modes according to the existing design.
Support:

* Light mode.
* Dark mode.
* System appearance.

Do not simply invert the light mode colors.
Use the actual dark mode colors, backgrounds, borders, text colors, and components represented in the existing design.
Ensure every screen supports both themes.
This includes:

* Authentication.
* Home.
* Active working sessions.
* Break states.
* Working-hour summaries.
* Leave requests.
* Forms.
* Notifications.
* Profile.
* Settings.
* Dialogs.
* Bottom sheets.
* Error states.
* Empty states.
* Offline states.

The selected theme must persist after restarting the application.
Verify that there are no unreadable labels, incorrect background colors, inconsistent components, or invisible icons in either theme.
14. Localization
The mobile application must support:

* English.
* German.
* Albanian.

All visible application text must use the localization system.
Do not hardcode English strings directly inside components.
Ensure translations cover:

* Navigation.
* Headings.
* Forms.
* Buttons.
* Labels.
* Validation messages.
* Error messages.
* Empty states.
* Notifications.
* Attendance statuses.
* Leave statuses.
* Date and time formatting.
* Settings.

Changing the language should update the entire application correctly.
The selected language must persist after restarting the application.
German text can be significantly longer than English.
Ensure all layouts support longer translations without:

* Clipped text.
* Overlapping components.
* Broken navigation.
* Incorrect button sizes.
* Unnecessary horizontal scrolling.

The backend should return stable error codes where appropriate so the mobile application can display localized messages.
Verify all three languages during the quality assurance process.
15. Development environment and infrastructure
Prepare a simple, professional local development environment.
Use Docker Compose for the required backend infrastructure.
Include:

* PostgreSQL.
* Backend configuration.
* Required environment variables.
* Appropriate development profiles.
* Lightweight database migrations.
* Development seed data.
* Development-only test accounts.
* Secure local configuration.
* Health checks.
* Git ignore configuration.

Make it easy to start the backend and connect the React Native application.
Configure the mobile application to communicate correctly with the backend when running on:

* Android emulator.
* iOS simulator.
* Physical Android device.
* Physical iPhone.

Handle the differences between localhost, emulator networking, simulator networking, and local network addresses appropriately.
Do not hardcode a single development IP address throughout the application.
Use environment-based API configuration.
For uploaded files, select a simple development approach that can be extended to a secure production storage solution.
Do not introduce AWS, Kubernetes, Redis, RabbitMQ, Kafka, or additional infrastructure unless there is an actual technical requirement.
I want the development environment to remain straightforward.
Prepare the system for future deployment, but do not spend time building complex deployment infrastructure at this stage.
Do not assume a particular production cloud provider.
Keep only minimal setup instructions if they are needed to start and test the applications.
16. Testing and quality assurance
Testing must be part of the implementation.
However, I want meaningful tests that verify important functionality rather than unnecessary tests created only to increase the test count.
Backend testing
Implement appropriate:

* Unit tests.
* Service tests.
* Controller tests.
* Repository tests where useful.
* Integration tests.
* Authentication tests.
* Authorization tests.
* Business validation tests.
* Database integration tests for critical functionality.
* Attendance concurrency tests.
* Idempotency tests.

Pay particular attention to:

* Clock-in.
* Clock-out.
* Starting and ending breaks.
* Multiple breaks.
* Invalid attendance transitions.
* Duplicate attendance events.
* Offline event synchronization.
* Out-of-order attendance events.
* Working-hour calculations.
* Overnight working sessions.
* Time zones.
* Daylight saving time.
* Correction requests.
* Correction approval.
* Leave calculations.
* Leave balance updates.
* Leave approval and rejection.
* Unauthorized access.
* Employee data isolation.
* Medical document security.

Use real PostgreSQL integration testing where it is important to verify database-specific behavior.
Do not rely exclusively on mocked repositories for critical transactional and database operations.
Mobile testing
Implement meaningful tests for:

* Authentication.
* Authentication persistence.
* Navigation.
* Critical component behavior.
* Attendance state management.
* Working timer calculations.
* Local persistence.
* Offline event queue.
* Synchronization.
* Form validation.
* API integration.
* Error handling.
* Localization.
* Theme switching.

Use available Android emulators or iOS simulators to verify the actual application.
Where possible, use automated screenshots to inspect and compare the implemented UI with the original MCP design.
Check every major screen and important screen state.
Do not claim a screen matches the design without actually inspecting the result when the available tools permit it.
Clearly distinguish between:

* Functionality verified through automated tests.
* Functionality verified using an emulator or simulator.
* Functionality requiring physical-device testing.

GPS, biometric authentication, camera access, push notifications, and some background behaviors may require physical-device verification.
Do not falsely claim that these features were tested on real devices if that was not possible.
End-to-end workflows
Verify complete workflows using the actual backend and mobile application wherever possible.
Attendance workflow

1. Administrator creates an employee account through the backend API.
2. Employee logs into the application.
3. Employee starts working.
4. GPS location is captured.
5. Employee starts a break.
6. Employee resumes working.
7. Employee takes another break.
8. Employee resumes working.
9. Employee stops working.
10. The working session is correctly stored.
11. The calculated hours appear correctly in the working-hours screen.

Offline attendance workflow

1. Employee logs into the application.
2. Internet connectivity is lost.
3. Employee starts working offline.
4. Employee starts a break offline.
5. Employee resumes working offline.
6. Employee closes and reopens the application.
7. The working timer and state remain correct.
8. Employee stops working offline.
9. Internet connectivity returns.
10. Attendance events synchronize correctly.
11. No duplicate records are created.
12. The backend calculates the correct working hours.

Time correction workflow

1. Employee submits a correction request.
2. Administrator retrieves the request through the backend API.
3. Administrator approves or rejects the request.
4. The relevant working-hour records are updated correctly if approved.
5. Employee receives the updated status.
6. Employee receives a notification.

Leave workflow

1. Employee views their current leave balance.
2. Employee submits a leave request.
3. Administrator retrieves the request.
4. Administrator approves or rejects the request.
5. The leave balance is updated correctly.
6. Employee receives the updated request status.
7. Employee receives a notification.

Authentication workflow

1. Employee logs into the application.
2. Employee closes and reopens the application.
3. Authentication remains valid where appropriate.
4. Access token expires.
5. The application refreshes the session correctly.
6. Employee logs out.
7. Protected information is no longer accessible.

Test realistic successful and unsuccessful situations.
Fix issues discovered during testing instead of simply reporting them as unfinished work.
17. Performance and code quality
I want this project to be implemented professionally from the beginning.
Backend requirements:

* Clean and readable Java code.
* Appropriate use of modern Java features.
* Efficient database access.
* Proper transaction management.
* No unnecessary queries.
* Avoid N+1 query problems.
* Appropriate pagination.
* Proper exception handling.
* Secure API endpoints.
* Consistent business logic.
* Appropriate validation.
* No unnecessary code duplication.

Mobile requirements:

* Clean TypeScript code.
* Reusable components.
* Efficient rendering.
* Appropriate caching.
* Avoid unnecessary network requests.
* Avoid unnecessary re-renders.
* Responsive interactions.
* Reliable navigation.
* Persistent authentication.
* Reliable offline storage.
* Proper memory management.
* Consistent visual quality.

Do not perform premature optimization.
Only introduce additional complexity when it solves a real problem.
Do not add unnecessary features, libraries, services, or architectural patterns simply because they are considered popular or advanced.
The goal is a maintainable, efficient, professional application.
18. Orchestration and parallel execution
Remember that you are the central orchestration session.
Your primary responsibilities are:

* Understanding the requirements.
* Inspecting the existing repository.
* Inspecting the existing MCP mobile design.
* Establishing the initial project foundation.
* Making appropriate architectural decisions.
* Creating an efficient execution plan.
* Dividing the work into independent tasks.
* Delegating tasks to separate Claude Code sessions or agents.
* Coordinating dependencies.
* Tracking progress.
* Reviewing implementation results.
* Resolving integration conflicts.
* Verifying the final application.

I want you to maximize parallel execution wherever it is safe and useful.
Do not implement everything sequentially in a single Claude Code session if the work can be divided effectively.
However, do not create unnecessary sessions that introduce more coordination overhead than actual implementation benefits.
Use isolated Git branches or worktrees where appropriate.
Before starting parallel implementation, establish:

* Initial repository structure.
* Technology versions.
* Shared configurations.
* Backend architecture.
* Mobile architecture.
* Basic database conventions.
* API contracts.
* Mobile design tokens.
* Reusable component conventions.
* Git branching strategy.
* File ownership.
* Testing requirements.

Keep this initial foundation practical.
Do not spend excessive time creating detailed plans, diagrams, reports, or documentation before starting actual development.
Establish enough shared context to allow separate sessions to work efficiently without conflicting with each other.
Potential implementation sessions could include:
Session 1 — Backend foundation, authentication, and security
Responsibilities:

* Spring Boot project setup.
* PostgreSQL configuration.
* Shared backend configuration.
* Spring Security.
* JWT authentication.
* Access and refresh tokens.
* Roles and permissions.
* Authentication APIs.
* Account management.
* Relevant tests.

Session 2 — Backend employee, team, and project management
Responsibilities:

* Employee entities and services.
* Employee administration APIs.
* Team management.
* Supervisor management.
* Project management.
* Job site management.
* Employee assignments.
* Working schedules.
* Relevant tests.

Session 3 — Backend attendance and working hours
Responsibilities:

* Attendance events.
* Working sessions.
* Start and stop work.
* Break management.
* Working-hour calculations.
* GPS attendance records.
* Offline event synchronization.
* Idempotency.
* Attendance validation.
* Timesheets.
* Relevant tests.

Session 4 — Backend leave, corrections, documents, and notifications
Responsibilities:

* Leave management.
* Leave balances.
* Leave request approval and rejection.
* Time correction requests.
* Correction approval and rejection.
* Document uploads.
* Notification management.
* Push notification integration.
* Relevant tests.

Session 5 — Mobile foundation, design system, and authentication
Responsibilities:

* React Native and Expo project setup.
* Navigation structure.
* Existing MCP design analysis.
* Shared design tokens.
* Reusable UI components.
* Light and dark themes.
* Localization foundations.
* API client.
* Secure authentication storage.
* Login implementation.
* Biometric authentication.
* Relevant tests.

Session 6 — Mobile Home, attendance, and offline functionality
Responsibilities:

* Home screen implementation according to the existing design.
* Working timer.
* Start Work.
* Stop Work.
* Break management.
* GPS location capture.
* Local attendance storage.
* Offline event queue.
* Synchronization.
* Attendance confirmations.
* Error handling.
* Offline UI states.
* Relevant tests.

Session 7 — Mobile working hours, leave, notifications, and profile
Responsibilities:

* Working-hours screens.
* Weekly and monthly summaries.
* Time correction screens.
* Leave management screens.
* Leave request forms.
* Document uploads.
* Notification center.
* Profile.
* Settings.
* Relevant API integration.
* Relevant tests.
* Exact implementation of the corresponding MCP design frames.

Session 8 — Integration and quality assurance
Responsibilities:

* Backend and mobile integration.
* Build verification.
* End-to-end workflows.
* Emulator or simulator testing.
* Visual comparison with the original MCP design.
* Localization testing.
* Light and dark mode testing.
* Security verification.
* Bug fixing.
* Final quality checks.

This is only a suggested division.
You should analyze the dependencies and determine the most efficient number of sessions and task distribution.
Some tasks can run immediately after the initial foundation is established.
Other tasks depend on shared authentication, database structure, API contracts, design components, or offline functionality.
Identify these dependencies before delegating work.
19. Delegation requirements
Each delegated session must receive:

* Relevant project context.
* Its specific responsibilities.
* Functional requirements.
* Relevant design frames, where applicable.
* Architectural guidelines.
* Allowed modification scope.
* API contracts.
* Dependencies.
* Acceptance criteria.
* Testing expectations.

Do not assume that a new Claude Code session automatically understands everything discussed in the main orchestration session.
Provide sufficient context for each session to complete its responsibilities correctly.
Do not allow multiple sessions to modify the same shared files simultaneously without coordination.
Pay particular attention to shared areas such as:

* Backend security configuration.
* Database migrations.
* Common exception handling.
* Shared backend entities.
* API contracts.
* Mobile navigation.
* Shared mobile components.
* API client configuration.
* Design tokens.
* Localization files.
* Authentication state.
* Offline synchronization logic.

Establish clear ownership of shared files.
If a session needs modifications outside its assigned scope, coordinate the changes centrally.
Do not blindly merge implementation results.
Review completed work, verify that it follows the agreed architecture, resolve conflicts, and run relevant tests before integration.
Use a shared understanding of the project rather than allowing each session to introduce independent architectural decisions.
20. Implementation priorities
I want the work organized into efficient implementation phases.
Phase 1 — Initial foundation

* Inspect the existing MCP mobile application design.
* Confirm technology versions.
* Establish the repository structure.
* Initialize the mobile application.
* Initialize the backend.
* Configure PostgreSQL and Docker Compose.
* Establish shared architectural conventions.
* Establish API contracts.
* Establish mobile design tokens and reusable component foundations.
* Create the initial Git commit.

Keep this phase as short and practical as possible.
Phase 2 — Core functionality

* Backend authentication and authorization.
* Employee management.
* Team and project management.
* Mobile authentication.
* Mobile navigation.
* Shared mobile components.
* Theme support.
* Localization foundations.

Execute independent backend and mobile tasks in parallel.
Phase 3 — Attendance and offline functionality

* Working sessions.
* Clock-in and clock-out.
* Break management.
* GPS attendance capture.
* Working-hour calculations.
* Persistent working timer.
* Offline attendance recording.
* Synchronization.
* Idempotency.
* Home screen implementation.

This is the core functionality of the entire application.
Phase 4 — Remaining employee functionality

* Working-hour history.
* Weekly and monthly timesheets.
* Time correction requests.
* Leave management.
* Leave approvals.
* Document uploads.
* Notifications.
* Profile.
* Settings.

Implement independent features in parallel where possible.
Phase 5 — Full integration

* Connect all mobile screens to the actual backend.
* Remove temporary mock data.
* Verify authentication.
* Verify administrative workflows through backend APIs.
* Verify complete employee workflows.
* Resolve integration inconsistencies.

Phase 6 — Final quality assurance

* Run backend tests.
* Run mobile tests.
* Build the applications.
* Run the mobile application on available emulators or simulators.
* Compare the actual UI with the existing design.
* Fix visual differences.
* Test all supported languages.
* Test light and dark modes.
* Verify offline behavior.
* Verify security and authorization.
* Fix discovered bugs.
* Complete final integration.

You may adjust these phases if you identify a more efficient approach.
21. What I do NOT want
I want you to avoid spending unnecessary time on activities that do not directly contribute to completing the application.
Do not create:

* Extensive technical documentation.
* Architecture reports.
* Detailed ER diagrams.
* Unnecessary Markdown files.
* Separate API documentation that duplicates Swagger.
* Large implementation reports.
* Unnecessary project management files.
* Complex deployment infrastructure.
* Unnecessary database migration strategies.
* Temporary administration dashboards.
* Temporary public websites.
* Unnecessary microservices.
* Placeholder frontend screens instead of real functionality.
* Fake API responses in the final implementation.
* Unnecessary architectural abstractions.

Keep only the minimal configuration, shared instructions, and setup information genuinely needed to develop, run, test, and coordinate the project.
I prefer actual implementation over extensive explanations of what could be implemented.
Make sensible technical decisions independently.
Do not ask me to approve every minor library choice, package name, class structure, or implementation detail.
Ask me only about important decisions that materially affect the business requirements, architecture, cost, security, or functionality.
22. Definition of done
A feature is not considered complete simply because code has been written.
It is complete only when:

* The required functionality is implemented.
* The code follows the agreed architecture.
* The mobile screen matches the original MCP design as closely as reasonably possible.
* The frontend and backend are correctly integrated.
* Real API data is used.
* Relevant business validations are implemented.
* Appropriate loading states are implemented.
* Appropriate empty states are implemented.
* Error handling is implemented.
* Relevant offline behavior is implemented.
* Localization is complete.
* Light and dark mode are supported.
* Security and permissions are verified.
* Relevant automated tests pass.
* The application builds successfully.
* Relevant functionality has been manually verified where possible.
* No unrelated functionality has been broken.

Do not leave:

* Incomplete functionality.
* Placeholder implementations.
* Fake success responses.
* Hardcoded mock data.
* Unnecessary TODO comments.
* Silently ignored exceptions.
* Broken navigation.
* Non-functional buttons.
* Incorrect API integrations.
* Missing translations.
* Broken dark mode screens.
* Inconsistent design components.

If something genuinely requires external credentials, company information, or physical-device testing, clearly identify it rather than pretending it is complete.
23. Your next action
For now, analyze everything provided in this prompt.
First:

1. Inspect the existing repository.
2. Access and carefully inspect the mobile application design we have just created using the connected MCP tools.
3. Understand all available design screens and user flows.
4. Evaluate the required technology stack.
5. Determine the most efficient implementation approach.
6. Identify which tasks depend on each other.
7. Determine which tasks can run in parallel.
8. Determine how many Claude Code sessions are actually needed.

Do not start implementing or delegating tasks until I approve the execution plan.
I want you to respond with a practical implementation plan containing:

* Your understanding of the project.
* Confirmation that you can access and understand the existing MCP design.
* Recommended technology stack and versions.
* Proposed repository structure.
* Proposed backend architecture.
* Proposed mobile architecture.
* Database approach.
* Authentication and authorization approach.
* Offline synchronization strategy.
* API integration approach.
* Implementation phases.
* Task breakdown.
* Task dependencies.
* Tasks that can run in parallel.
* Recommended number of Claude Code sessions.
* Responsibilities and file ownership for each session.
* Estimated implementation time per task.
* Estimated overall completion time considering parallel execution.
* Potential technical risks.
* Required external credentials or services.
* Important missing business requirements.
* Testing and integration approach.

Keep the execution plan comprehensive enough to coordinate the project properly, but do not turn it into an unnecessarily long architectural document.
Be realistic about implementation time and distinguish between actual coding, integration, testing, and external configuration.
Do not block the entire project because of minor unanswered questions.
Use sensible defaults for non-critical technical decisions.
Once I approve the execution plan, you are authorized to proceed with the approved implementation.
After approval:

* Establish the project foundation.
* Start the necessary parallel Claude Code sessions.
* Coordinate their work.
* Monitor implementation progress.
* Review their changes.
* Resolve dependencies and integration issues.
* Run the application.
* Test the functionality.
* Compare the implemented UI against the existing MCP design.
* Fix discovered problems.
* Continue through the implementation phases until the agreed scope is complete.

Do not unnecessarily stop and wait for my approval after every individual task or milestone.
Only stop and ask me when an important business decision, unavailable external dependency, or significant change of scope genuinely requires my input.
Your main objective is to deliver a fully functional, professionally implemented React Native mobile application with a properly integrated Java Spring Boot backend, using the exact mobile application design we have already created.
I want us to work efficiently, use parallel execution intelligently, avoid unnecessary complexity, and deliver a high-quality application rather than spending excessive time planning and documenting it.
