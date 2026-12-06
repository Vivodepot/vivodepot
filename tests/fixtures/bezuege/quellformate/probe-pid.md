---
title: "Erfundenes Rulebook (Probe)"
...

# Probe-Rulebook

| Version | Date | Description |
|---------|------------|------------|
| 0.1 | 1 Jan 2099 | Erste Fassung. |
| 0.2 | 2 Feb 2099 | Zweite Fassung. |

## 2 Attributes

| **Data Identifier** | **Definition** | **Example value** |
|------------------------|--------------|------------------|
| family_name | Nachname. | Muster |
| birth_date | Geburtstag. | 01-01-2000 |
| only_in_chapter_two | Steht nur hier. | x |

## 4 SD-JWT VC-based encoding

Die Tabellen bilden die Datenkennungen auf Claim-Namen ab.

| **Data Identifier** | **Attribute identifier** | **Encoding format** |**Reference/Notes** |
|-------------------- |--------------------------|---------------------|--------------------|
| family_name | family_name | string | Section 5.1 of [OIDC] |
| birth_date | birthdate | string, YYYY-MM-DD | Section 5.1 of [OIDC] |
| birth_place | place_of_birth | JSON structure | At least one of the members (country, region or locality) SHALL be present |
| resident_city | address.locality | string | Section 5.1 of [OIDC] |

Zwischentext.

| **Data Identifier** | **Attribute identifier** | **Encoding format** | **Notes** |
|---------------------|--------------------------|---------------------|-----------|
| expiry_date | `date_of_expiry` | string | |

## 5 Usage

| **Data Identifier** | **Attribute identifier** | **Encoding format** |
|---|---|---|
| later | not_sd_jwt | string |
