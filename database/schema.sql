CREATE DATABASE IF NOT EXISTS ecodex_avian;
USE ecodex_avian;

CREATE TABLE IF NOT EXISTS Users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    share_public_map BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS Species (
    species_id INT AUTO_INCREMENT PRIMARY KEY,
    common_name VARCHAR(100) NOT NULL,
    scientific_name VARCHAR(100) NOT NULL,
    conservation_status VARCHAR(50) DEFAULT 'Least Concern',
    description TEXT,
    UNIQUE KEY uq_species_names (common_name, scientific_name)
);

CREATE TABLE IF NOT EXISTS Sightings (
    sighting_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    species_id INT NOT NULL,
    image_path VARCHAR(255) NOT NULL,
    confidence_score DECIMAL(5,2),
    latitude DECIMAL(10,8) NOT NULL,
    longitude DECIMAL(11,8) NOT NULL,
    city VARCHAR(100),
    state VARCHAR(100),
    observed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sightings_state (state),
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (species_id) REFERENCES Species(species_id)
);

CREATE TABLE IF NOT EXISTS User_Dex (
    user_id INT NOT NULL,
    species_id INT NOT NULL,
    first_caught_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    sighting_count INT DEFAULT 1,
    PRIMARY KEY (user_id, species_id),
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (species_id) REFERENCES Species(species_id)
);

-- 1:1 species enrichment for the scanner card & EcoDex species details
CREATE TABLE IF NOT EXISTS Bird_Info (
    info_id INT AUTO_INCREMENT PRIMARY KEY,
    species_id INT NOT NULL UNIQUE,
    etymology TEXT,
    living_conditions TEXT,
    common_states VARCHAR(255), -- e.g. 'Pulau Pinang, Perak, Selangor'
    conservation_notes TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (species_id) REFERENCES Species(species_id) ON DELETE CASCADE
);

-- State-level overview for the map's (i) popup next to each state header
CREATE TABLE IF NOT EXISTS State_Bird_Info (
    state_name VARCHAR(100) PRIMARY KEY,
    living_conditions_summary TEXT,
    common_birds_summary TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Track user experience point XP
CREATE TABLE IF NOT EXISTS User_XP (
    user_id INT NOT NULL PRIMARY KEY,
    user_xp INT NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);
