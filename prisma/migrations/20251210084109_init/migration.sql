-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "firstName" TEXT,
    "lastName" TEXT,
    "company" TEXT NOT NULL,
    "companyDomain" TEXT,
    "linkedIn" TEXT,
    "email" TEXT,
    "emailConfidence" INTEGER,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailSource" TEXT,
    "role" TEXT NOT NULL,
    "targetRole" TEXT,
    "jobPostingUrl" TEXT,
    "jobDescription" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Email" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contactId" TEXT NOT NULL,
    "resumeId" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "bodyHtml" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "scheduledAt" DATETIME,
    "sentAt" DATETIME,
    "openedAt" DATETIME,
    "repliedAt" DATETIME,
    "errorMessage" TEXT,
    "gmailMessageId" TEXT,
    "gmailThreadId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Email_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Email_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Resume" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "pdfPath" TEXT,
    "pdfFileName" TEXT,
    "pdfSize" INTEGER,
    "filePath" TEXT,
    "textContent" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DailyStats" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "emailsSent" INTEGER NOT NULL DEFAULT 0,
    "emailsFailed" INTEGER NOT NULL DEFAULT 0,
    "emailsScheduled" INTEGER NOT NULL DEFAULT 0,
    "emailsOpened" INTEGER NOT NULL DEFAULT 0,
    "replies" INTEGER NOT NULL DEFAULT 0,
    "bounces" INTEGER NOT NULL DEFAULT 0,
    "interviews" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'settings',
    "dailyLimit" INTEGER NOT NULL DEFAULT 40,
    "warmupMode" BOOLEAN NOT NULL DEFAULT true,
    "warmupDay" INTEGER NOT NULL DEFAULT 1,
    "sendStartHour" INTEGER NOT NULL DEFAULT 9,
    "sendEndHour" INTEGER NOT NULL DEFAULT 18,
    "minDelay" INTEGER NOT NULL DEFAULT 120000,
    "maxDelay" INTEGER NOT NULL DEFAULT 300000,
    "autoFollowUp" BOOLEAN NOT NULL DEFAULT true,
    "followUpDays" INTEGER NOT NULL DEFAULT 4,
    "maxFollowUps" INTEGER NOT NULL DEFAULT 3,
    "gmailConnected" BOOLEAN NOT NULL DEFAULT false,
    "gmailEmail" TEXT,
    "userName" TEXT,
    "userSignature" TEXT,
    "llmPrompt" TEXT,
    "resumePath" TEXT,
    "resumeText" TEXT,
    "emailTemplate" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "targetRole" TEXT,
    "resumeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "startDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endDate" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "EmailPatternCache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "domain" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "examples" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "FollowUp" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contactId" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "dueDate" DATETIME NOT NULL,
    "reviewedAt" DATETIME,
    "reviewNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contactId" TEXT NOT NULL,
    "emailId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "dueDate" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME
);

-- CreateTable
CREATE TABLE "BounceLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "emailId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "emailAddress" TEXT NOT NULL,
    "bounceType" TEXT NOT NULL,
    "reason" TEXT,
    "detectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved" BOOLEAN NOT NULL DEFAULT false
);

-- CreateTable
CREATE TABLE "EmailMetrics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "emailId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "templateUsed" TEXT,
    "templateReason" TEXT,
    "subjectLength" INTEGER,
    "bodyLength" INTEGER,
    "hasLinkedIn" BOOLEAN NOT NULL DEFAULT false,
    "sentAt" DATETIME,
    "sentHour" INTEGER,
    "sentDayOfWeek" INTEGER,
    "sentWeekOfYear" INTEGER,
    "sentMonth" INTEGER,
    "recipientRole" TEXT,
    "recipientLevel" TEXT,
    "companySize" TEXT,
    "industry" TEXT,
    "outcome" TEXT NOT NULL DEFAULT 'pending',
    "repliedAt" DATETIME,
    "replyTimeHours" INTEGER,
    "bouncedAt" DATETIME,
    "interviewAt" DATETIME,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "followUpCount" INTEGER NOT NULL DEFAULT 0,
    "aiConfidence" INTEGER,
    "specificReasons" TEXT,
    "recentWin" TEXT,
    "wasEdited" BOOLEAN NOT NULL DEFAULT false,
    "editedSubject" BOOLEAN NOT NULL DEFAULT false,
    "editedBody" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "WeeklyAnalytics" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "weekStart" DATETIME NOT NULL,
    "emailsSent" INTEGER NOT NULL DEFAULT 0,
    "emailsScheduled" INTEGER NOT NULL DEFAULT 0,
    "replies" INTEGER NOT NULL DEFAULT 0,
    "interviews" INTEGER NOT NULL DEFAULT 0,
    "bounces" INTEGER NOT NULL DEFAULT 0,
    "noReplies" INTEGER NOT NULL DEFAULT 0,
    "replyRate" REAL NOT NULL DEFAULT 0,
    "interviewRate" REAL NOT NULL DEFAULT 0,
    "bounceRate" REAL NOT NULL DEFAULT 0,
    "bestTemplate" TEXT,
    "bestHour" INTEGER,
    "bestDay" INTEGER,
    "avgReplyTimeHrs" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "DailyStats_date_key" ON "DailyStats"("date");

-- CreateIndex
CREATE UNIQUE INDEX "EmailPatternCache_domain_key" ON "EmailPatternCache"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "EmailMetrics_emailId_key" ON "EmailMetrics"("emailId");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyAnalytics_weekStart_key" ON "WeeklyAnalytics"("weekStart");
