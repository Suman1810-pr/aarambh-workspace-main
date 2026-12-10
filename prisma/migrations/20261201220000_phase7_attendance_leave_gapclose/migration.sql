-- AlterTable LeaveType accrual fields
ALTER TABLE `LeaveType`
  ADD COLUMN `accrualDaysPerYear` DECIMAL(7, 2) NULL,
  ADD COLUMN `carryForwardMax` DECIMAL(7, 2) NULL;

-- AlterTable LeaveApplication reason/document/clarification
ALTER TABLE `LeaveApplication`
  ADD COLUMN `reason` TEXT NULL,
  ADD COLUMN `documentFileId` CHAR(26) NULL,
  ADD COLUMN `clarificationNote` TEXT NULL,
  ADD COLUMN `decisionNote` TEXT NULL;

-- CreateTable AttendanceCorrection
CREATE TABLE `AttendanceCorrection` (
    `id` CHAR(26) NOT NULL,
    `attendanceId` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `proposedCheckInAt` DATETIME(3) NULL,
    `proposedCheckOutAt` DATETIME(3) NULL,
    `reason` TEXT NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
    `decidedById` CHAR(26) NULL,
    `decisionNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AttendanceCorrection_employeeId_status_idx`(`employeeId`, `status`),
    INDEX `AttendanceCorrection_attendanceId_idx`(`attendanceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AttendanceCorrection` ADD CONSTRAINT `AttendanceCorrection_attendanceId_fkey` FOREIGN KEY (`attendanceId`) REFERENCES `Attendance`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `AttendanceCorrection` ADD CONSTRAINT `AttendanceCorrection_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `AttendanceCorrection` ADD CONSTRAINT `AttendanceCorrection_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `LeaveApplication` ADD CONSTRAINT `LeaveApplication_documentFileId_fkey` FOREIGN KEY (`documentFileId`) REFERENCES `FileAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX `LeaveApplication_documentFileId_idx` ON `LeaveApplication`(`documentFileId`);
