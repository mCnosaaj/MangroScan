# 7. Drone Operator mobile application

The iPad-oriented figures show the installed Expo application code running in its browser target at 820 × 1180 CSS pixels in portrait. The device setting enables tablets and locks portrait orientation. These figures demonstrate the app UI with training responses. Native iPad file permissions, GPS, camera access and aircraft hardware were outside the browser run.

## Sign in and open field work

1. Open MangroScan and enter **Email address** and **Password**.
2. Tap **Sign in**. The app retrieves the assigned work when the connection and credentials permit.
3. Use the bottom tabs **Work**, **Missions**, **Checklists**, **Uploads**, **Sync** and **Settings**. The validation tab is hidden for the Drone Operator role.

{{figure:ipad-sign-in}}

{{figure:ipad-work}}

## Review the assignment

1. Tap **Missions** and choose the assigned mission. Verify the title, site, planned schedule and objective.
2. Open its assigned flight. Confirm the aircraft and whether the flight is **Manual** or an **Autonomous plan**.
3. Use **Open site coordinates on map** where coordinates are present. Confirm the actual survey boundary and hazards against your mission briefing.

{{figure:ipad-assigned-mission}}

Aircraft, sensors and batteries must be checked on site. If a listed assignment or resource is missing, confirm it with the Researcher. The displayed plan does not establish readiness or telemetry.

## Record preflight and execute the flight

1. Tap **Open pre-flight checklist**. Inspect the battery, weather, position fix, camera, LiDAR or depth sensor when applicable, and storage.
2. Record the actual checklist answers and an explanatory note if necessary. Tap **Save checklist**. Review the returned result and resolve failed items before takeoff.
3. Return to the assigned flight. When ready, use **Record takeoff**, review the confirmation and tap **Confirm**.
4. Operate the aircraft through the approved field workflow. After landing, use **Record flight completion**. If the flight cannot proceed, use **Abort flight** or **Mark flight failed** when available and supply the reason.
5. Open and save the post-flight checklist. Check the resulting state before opening uploads.

{{figure:ipad-preflight}}

## Submit captures

1. Open **Uploads** or **Upload captures** from the eligible flight. Verify the selected mission and flight.
2. Choose the available capture mode or **Pick Files**. Select the image or video recorded for that flight. Use the file type and limits shown in the application.
3. Review selected files and notes before submitting the queue. Use **Sync** to confirm what was sent and retry eligible failures when connected.

{{figure:ipad-uploads-locked}}

{{figure:ipad-sync}}

The browser demonstration verifies the lock and the status screens. The device file picker and a real upload are separate verification cases. Use Web for E57 registration if the mobile screen has no sensor dataset control. Do not assume that queuing a local record guarantees it was accepted by Laravel.

## Close field activity

Confirm completion and post-flight review for each assigned flight. Review the upload list and outstanding queue items. The authorized Researcher finalizes the survey mission in Web after the required flights are complete. Use **Settings** to review the local field session or sign out.

{{figure:ipad-settings}}

On a connection failure, keep the source files, check the signed-in identity and reconnect. If recovery does not update the queue, contact the administrator with the mission, flight, file name and message. Avoid clearing field records until their server receipt has been checked.
