# Les jeux du réveillon

Jeux de party pour la télé : le jeu s'affiche sur la télé ou l'ordi, chaque joueur scanne le code QR et son cellulaire devient sa manette. Aucun compte, rien à installer.

- `index.html` : l'écran de jeu (télé ou ordi).
- `manette.html` : la manette sur cellulaire.
- `js/contenu.js` : toutes les questions et tous les défis, faciles à modifier.

La liaison télé ↔ cells passe par un relais MQTT public et gratuit (EMQX, HiveMQ ou Mosquitto en secours).

Bibliothèques incluses : MQTT.js (licence MIT) et qrcode-generator (licence MIT).
