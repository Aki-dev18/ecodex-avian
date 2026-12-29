CREATE DATABASE IF NOT EXISTS ecodex_avian;
USE ecodex_avian;

CREATE TABLE Users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    share_public_map BOOLEAN NOT NULL DEFAULT TRUE,
);

CREATE TABLE Species (
    species_id INT AUTO_INCREMENT PRIMARY KEY,
    common_name VARCHAR(100) NOT NULL,
    scientific_name VARCHAR(100) NOT NULL,
    conservation_status VARCHAR(50) DEFAULT 'Least Concern',
    description TEXT
);

CREATE TABLE Sightings (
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
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (species_id) REFERENCES Species(species_id)
);

CREATE TABLE User_Dex (
    user_id INT NOT NULL,
    species_id INT NOT NULL,
    first_caught_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    sighting_count INT DEFAULT 1,
    PRIMARY KEY (user_id, species_id),
    FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (species_id) REFERENCES Species(species_id)
);