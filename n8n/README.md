# n8n Automation — Dynamic Attendance Report (HOD / Class Incharge)

Import [hod-attendance-report.workflow.json](./hod-attendance-report.workflow.json) into your n8n instance (`https://n8n-latest-yply.onrender.com`) via **Workflows → Import from File**.

## Supported Webhook Inputs (`POST /webhook/hod-attendance-report`)

All fields are optional and can be sent in the JSON body (or query string):

| Field | Example | Behavior |
| :--- | :--- | :--- |
| `hodEmail` | `"hod.csbs@college.edu"` | Recipient when sending to HOD (defaults to `gk.pikachu17@gmail.com` if no recipient is supplied) |
| `inchargeEmail` | `"incharge@college.edu"` | Recipient when sending to Class Incharge |
| `recipientEmail` / `email` | `"faculty@college.edu"` | Generic recipient address (paired with `recipientRole`) |
| `recipientRole` / `role` | `"hod"` \| `"incharge"` \| `"both"` | Explicit routing mode; auto-detected from `hodEmail` / `inchargeEmail` if omitted |
| `recipientName` | `"Dr. Priya"` | Optional custom greeting (`Dear Dr. Priya,`) |
| `date` | `"2026-12-05"` | Target date (`YYYY-MM-DD`, defaults to today in `Asia/Kolkata`) |
| `department` | `"CSBS"` | Optional department filter (defaults to all departments) |
| `teacherName` | `"Prof. Kumar"` | Optional sender name shown in the report header |
| `note` | `"1st hour attendance"` | Optional note box included in the email |
| `includePresentList` | `true` | Also renders the Presentees table in the email body |

## Setup in n8n

1. Open **Fetch Attendance from NeonDB** and attach your NeonDB **Postgres account** credential (`SSL: Require`).
2. Open **Send Email (With Absentees CSV)**, **Send Email (Summary Only)**, and **Alert DB Unavailable** and select your **Gmail OAuth2** credential.
3. Toggle the workflow **Active** so `https://n8n-latest-yply.onrender.com/webhook/hod-attendance-report` is live.

## Trigger Examples

```powershell
# 1. Send to Class Incharge
Invoke-RestMethod -Method Post -Uri "https://n8n-latest-yply.onrender.com/webhook/hod-attendance-report" `
  -ContentType "application/json" `
  -Body '{"inchargeEmail":"incharge@college.edu","department":"CSBS","date":"2026-12-05"}'

# 2. Send to HOD
Invoke-RestMethod -Method Post -Uri "https://n8n-latest-yply.onrender.com/webhook/hod-attendance-report" `
  -ContentType "application/json" `
  -Body '{"hodEmail":"hod@college.edu","department":"CSBS"}'

# 3. Send to Both HOD and Class Incharge with note & presentees list
Invoke-RestMethod -Method Post -Uri "https://n8n-latest-yply.onrender.com/webhook/hod-attendance-report" `
  -ContentType "application/json" `
  -Body '{"hodEmail":"hod@college.edu","inchargeEmail":"incharge@college.edu","recipientRole":"both","includePresentList":true,"note":"Morning roll call"}'
```
