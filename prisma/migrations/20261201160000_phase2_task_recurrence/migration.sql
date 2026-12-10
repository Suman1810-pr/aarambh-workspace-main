-- CreateTable
CREATE TABLE `TaskRecurrence` (
    `id` CHAR(26) NOT NULL,
    `taskId` CHAR(26) NOT NULL,
    `frequency` VARCHAR(32) NOT NULL,
    `intervalCount` INTEGER NOT NULL DEFAULT 1,
    `nextRunAt` DATETIME(3) NOT NULL,
    `lastSpawnedAt` DATETIME(3) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TaskRecurrence_taskId_key`(`taskId`),
    INDEX `TaskRecurrence_isActive_nextRunAt_idx`(`isActive`, `nextRunAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TaskRecurrence` ADD CONSTRAINT `TaskRecurrence_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
