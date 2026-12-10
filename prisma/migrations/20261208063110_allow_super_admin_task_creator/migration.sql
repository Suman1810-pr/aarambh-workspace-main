-- DropForeignKey
ALTER TABLE `Task` DROP FOREIGN KEY `Task_creatorId_fkey`;

-- AlterTable
ALTER TABLE `Task` ADD COLUMN `createdByUserId` CHAR(26) NULL,
    MODIFY `creatorId` CHAR(26) NULL;

-- CreateIndex
CREATE INDEX `Task_createdByUserId_idx` ON `Task`(`createdByUserId`);

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_creatorId_fkey` FOREIGN KEY (`creatorId`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_createdByUserId_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
