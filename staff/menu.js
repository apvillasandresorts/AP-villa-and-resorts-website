/**
 * AP Villas staff app · menu for the bill maker. Prices are the "AP Villas menu price" column of the Pure Veg menu card
 * (ap-villas-print/05-Menu-pricing-sheet.csv, December 2026). When the printed menu changes, change the price here.
 * Staff can still change a rate on any bill line. Services have no fixed price: the staff type the amount.
 * [section, English name (printed on the bill), Hindi name (shown to staff), price ₹, bill category]
 */
(function () {
  'use strict';
  window.StaffMenu = [
    ['thalis', 'Malwa Dal Bafla Thali', 'मालवा दाल बाफला थाली', 289], ['thalis', 'AP Villas Special Thali', 'AP Villas स्पेशल थाली', 375], ['thalis', 'Home-style Thali', 'घर जैसी थाली', 225],
    ['thalis', 'Sev Tamatar Thali', 'सेव टमाटर थाली', 289], ['thalis', 'Sabzi Poori Thali', 'सब्ज़ी पूरी थाली', 325], ['thalis', 'Fariyali Vrat Thali', 'फरियाली व्रत थाली', 289],
    ['main', 'Paneer Butter Masala', 'पनीर बटर मसाला', 289], ['main', 'Shahi Matar Paneer', 'शाही मटर पनीर', 275], ['main', 'Veg Diwani Handi', 'वेज दीवानी हांडी', 389], ['main', 'Palak Corn', 'पालक कॉर्न', 239],
    ['main', 'Sev Tamatar', 'सेव टमाटर', 200], ['main', 'Dal Makhani', 'दाल मखनी', 250], ['main', 'Dal Tadka', 'दाल तड़का', 189], ['main', 'Jeera Aloo', 'जीरा आलू', 175],
    ['breads', 'Tawa Roti', 'तवा रोटी', 19], ['breads', 'Plain Paratha', 'सादा पराठा', 45], ['breads', 'Stuffed Paratha', 'भरवां पराठा', 75], ['breads', 'Tandoori Lachha Paratha', 'तंदूरी लच्छा पराठा', 80], ['breads', 'Poori Bhaji', 'पूरी भाजी', 150],
    ['rice', 'Steamed Rice', 'सादा चावल', 125], ['rice', 'Jeera Rice', 'जीरा राइस', 160], ['rice', 'Veg Pulao', 'वेज पुलाव', 200], ['rice', 'Dal Makhani Rice Bowl', 'दाल मखनी राइस बाउल', 310],
    ['snacks', 'Indori Poha', 'इंदौरी पोहा', 75], ['snacks', 'Poha Jalebi', 'पोहा जलेबी', 100], ['snacks', 'Dal Kachori (2)', 'दाल कचौरी (2)', 60], ['snacks', 'Samosa (2)', 'समोसा (2)', 50], ['snacks', 'Vegetable Appe (6)', 'वेज अप्पे (6)', 125],
    ['sweets', 'Gulab Jamun (2)', 'गुलाब जामुन (2)', 75], ['sweets', 'Rabri', 'रबड़ी', 100],
    ['drinks', 'Masala Chai', 'मसाला चाय', 39], ['drinks', 'Masala Chhaach', 'मसाला छाछ', 125], ['drinks', 'Sweet Lassi', 'मीठी लस्सी', 100],
    ['services', 'Aarti & puja arrangement', 'आरती और पूजा व्यवस्था', 0, 'aarti'], ['services', 'Car / taxi', 'गाड़ी / टैक्सी', 0, 'travel'], ['services', 'Late check-out', 'देर से चेक-आउट', 0, 'extra_stay'],
    ['services', 'Extra stay', 'अतिरिक्त रुकना', 0, 'extra_stay'], ['services', 'Laundry', 'कपड़े धुलाई', 0, 'laundry'], ['services', 'Extra mattress', 'अतिरिक्त गद्दा', 0, 'other'],
  ].map(function (r) { return { sec: r[0], en: r[1], hi: r[2], rate: r[3], cat: r[4] || 'dining' }; });
})();
