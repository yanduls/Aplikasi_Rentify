-- Jalankan sekali pada database Rentify yang sudah ada.
USE rentify;

ALTER TABLE `user`
    MODIFY COLUMN no_sim VARCHAR(30) NULL COMMENT 'Nomor lama tanpa golongan yang pasti',
    ADD COLUMN no_sim_a VARCHAR(30) NULL AFTER no_sim,
    ADD COLUMN no_sim_c VARCHAR(30) NULL AFTER no_sim_a;

-- Nomor akun bergolongan ganda tetap tersimpan sebagai data lama karena golongannya tidak diketahui.
UPDATE `user` SET no_sim_a = no_sim, no_sim = NULL WHERE jenis_sim = 'A' AND no_sim IS NOT NULL;
UPDATE `user` SET no_sim_c = no_sim, no_sim = NULL WHERE jenis_sim = 'C' AND no_sim IS NOT NULL;
