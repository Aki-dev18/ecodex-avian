import express from "express";
import cors from "cors";
import mysql from "mysql2/promise";

const app = express();
app.use(cors({ origin: "http://localhost:5173"}));

const pool = mysql.createPool ({
   host: "127.0.0.1",
   port: 3306,
   user: "root",
   password: "",
   database: "ecodex_avian",
   waitForConnections: true,
   connectionLimit: 10,
});

app.get("/api/species", async (req, res) => {
    try{

        const [rows] = await pool.query(`
            SELECT 
                species_id AS speciesID,
                common_name AS commonName,
                scientific_name AS scientificName,
                conservation_status,
                description
            FROM species
            `);
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to load species" });
    }
});

app.get("/api/user_dex/:user_id", async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT 
                user_id AS userID,
                species_id AS speciesID,
                first_caught_at AS firstCaught,
                sighting_count AS sightingCount
            FROM user_dex
            WHERE user_id = ?`,
            [req.params.user_id]
        );
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to load user dex"});
    }
    
});

app.listen(4000, () => console.log("API running on http://localhost:4000"));