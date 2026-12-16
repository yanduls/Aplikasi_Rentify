-- Tarif per jam untuk semua unit dari enam model motor, termasuk unit cadangan.
USE rentify;

UPDATE kendaraan AS v
JOIN kategori AS k ON k.id_kategori = v.id_kategori AND k.jenis_kendaraan = 'motor'
JOIN (
    SELECT 'Honda' AS merek, 'Beat' AS model, 13750 AS tarif
    UNION ALL SELECT 'Honda', 'Scoopy', 18750
    UNION ALL SELECT 'Yamaha', 'Aerox Connected 155', 22500
    UNION ALL SELECT 'Piaggio', 'Vespa Sprint', 31250
    UNION ALL SELECT 'Yamaha', 'NMAX Connected 165', 25000
    UNION ALL SELECT 'Yamaha', 'XMAX 250 Connected', 35000
) AS t ON t.merek = v.merek AND t.model = v.model
SET v.hargaSewa_perJam = t.tarif
WHERE v.hargaSewa_perJam <> t.tarif;
