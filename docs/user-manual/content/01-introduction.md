# 1. Introduction to MangroScan

MangroScan connects institutional survey planning with field capture, scientific review and reporting. The Web portal manages sites, mission teams, equipment, captured assets and research outputs. The mobile client gives assigned Drone Operators field access to missions, checklists, flight records and file uploads.

## Where to start

| If you need to | Open | Read |
|---|---|---|
| Request organization access | Web sign-in | Chapter 2 |
| Approve access or manage equipment | Administrator Web | Chapter 5 |
| Plan a survey, flight or research report | Researcher Web | Chapters 4, 6 and 14 |
| Record a flight or upload captures | Expo field app or Operator Web | Chapters 7 and 8 |
| Inspect a scan or review a prediction | Web analysis and validation | Chapters 9–13 |

{{diagram:system}}

## How survey evidence moves

Laravel records ownership, permissions, missions, files, processing jobs and results. The AI service accepts supported aerial media for model inference. A separate worker processes supported E57 datasets and publishes the available artifacts. The Web portal displays the linked evidence so a qualified reviewer can confirm or correct it. Reports read the available mission evidence and carry the applicable permissions.

The examples use training records where a real workflow would write data. Where a figure shows reference scan data, its caption identifies the reference dataset and its limitations. Field staff should consult their institution’s flight and safety procedures when operating aircraft. MangroScan’s workflow records and plans are administrative and research evidence.
