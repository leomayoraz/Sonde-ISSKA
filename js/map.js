
// ============================================================
// SONDE-ISSKA — CARTE DES STATIONS DE MESURE
// ============================================================


// ============================================================
// 0. CHARGEMENT DE LA CONFIGURATION
// ============================================================

(async function initialiserCarte() {

    try {

        const canton = document.body.dataset.canton;

        const reponseConfig = await fetch(
            "configurations/configurations.json"
        );

        if (!reponseConfig.ok) {
            throw new Error(
                "Impossible de charger configurations/configurations.json"
            );
        }

        const configurations = await reponseConfig.json();
        const config = configurations[canton];

        if (!config) {
            throw new Error(
                `Configuration non reconnue : "${canton}".`
            );
        }

        const couleursEtat = config.couleursEtat || {
            "Actif": "#279653",
            "Inactif": "#808080"
        };

        const etatsLieux = config.etatsLieux || [
            "Actif",
            "Inactif"
        ];

        const colonnes = config.colonnes;

        const cheminSymboles = "symboles/";


// ============================================================
// 1. INITIALISATION DE LA CARTE
// ============================================================

const centreInitial = config.centreInitial || [46.8, 8.2];
const zoomInitial = config.zoomInitial || 8;

const map = L.map("map", {
    zoomControl: false
}).setView(centreInitial, zoomInitial);

let vueInitiale = null;

L.control.zoom({
    position: "bottomright"
}).addTo(map);


// ============================================================
// 2. BOUTON RETOUR À LA VUE INITIALE
// ============================================================

const boutonAccueil = L.control({
    position: "bottomright"
});

boutonAccueil.onAdd = function () {

    const bouton = L.DomUtil.create(
        "button",
        "patrimoine-bouton-accueil"
    );

    bouton.type = "button";
    bouton.title = "Revenir à la vue initiale";
    bouton.setAttribute("aria-label", bouton.title);

    bouton.innerHTML = `
        <svg viewBox="0 0 24 24"
             width="19"
             height="19"
             fill="none"
             stroke="currentColor"
             stroke-width="1.8"
             stroke-linecap="round"
             stroke-linejoin="round">
            <path d="m3 10 9-7 9 7"></path>
            <path d="M5 9v12h14V9"></path>
            <path d="M9 21v-7h6v7"></path>
        </svg>
    `;

    bouton.addEventListener("click", function () {

        if (vueInitiale) {
            map.fitBounds(
                vueInitiale.bounds,
                vueInitiale.options
            );
        } else {
            map.setView(centreInitial, zoomInitial);
        }

    });

    L.DomEvent.disableClickPropagation(bouton);

    return bouton;
};

boutonAccueil.addTo(map);


// ============================================================
// 3. GÉOLOCALISATION
// ============================================================

let marqueurPosition = null;
let cerclePrecision = null;

let suiviActif = false;
let centrageActif = false;
let premierePositionEnAttente = false;

let boutonLocalisationElement = null;


// ------------------------------------------------------------
// Apparence du bouton GPS
// ------------------------------------------------------------

function actualiserBoutonLocalisation() {

    const bouton = boutonLocalisationElement;

    if (!bouton) return;

    const image = bouton.querySelector("svg");

    if (suiviActif && !centrageActif) {

        image.innerHTML = `
            <circle cx="12" cy="12" r="8"></circle>
            <circle cx="12" cy="12" r="2"></circle>
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path>
        `;

    } else {

        image.innerHTML = `
            <circle cx="12" cy="12" r="8"></circle>
            <circle cx="12" cy="12" r="2"></circle>
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path>
        `;

    }

    bouton.classList.toggle("suivi-actif", suiviActif);

    if (!suiviActif) {

        bouton.title = "Démarrer le suivi GPS";

    } else if (centrageActif) {

        bouton.title = "Arrêter le suivi GPS";

    } else {

        bouton.title = "Recentrer la carte sur votre position";

    }

    bouton.setAttribute("aria-label", bouton.title);
}


// ------------------------------------------------------------
// Bouton GPS
// ------------------------------------------------------------

const boutonLocalisation = L.control({
    position: "bottomright"
});

boutonLocalisation.onAdd = function () {

    const bouton = L.DomUtil.create(
        "button",
        "patrimoine-bouton-accueil patrimoine-localisation"
    );

    bouton.type = "button";

    bouton.innerHTML = `
        <svg viewBox="0 0 24 24"
             width="19"
             height="19"
             fill="none"
             stroke="currentColor"
             stroke-width="1.8"
             stroke-linecap="round"
             stroke-linejoin="round">
            <circle cx="12" cy="12" r="8"></circle>
            <circle cx="12" cy="12" r="2"></circle>
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path>
        </svg>
    `;

    boutonLocalisationElement = bouton;

    actualiserBoutonLocalisation();

    bouton.addEventListener("click", function () {

        if (!navigator.geolocation) {

            alert(
                "La géolocalisation n'est pas disponible sur cet appareil."
            );

            return;
        }

        // Démarrer le suivi
        if (!suiviActif) {

            suiviActif = true;
            centrageActif = true;
            premierePositionEnAttente = true;

            actualiserBoutonLocalisation();

            map.locate({
                watch: true,
                setView: false,
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 2000
            });

            return;
        }

        // Reprendre le centrage
        if (!centrageActif) {

            centrageActif = true;

            actualiserBoutonLocalisation();

            if (marqueurPosition) {

                map.panTo(marqueurPosition.getLatLng(), {
                    animate: true,
                    duration: 0.5
                });

            }

            return;
        }

        // Arrêter le suivi
        map.stopLocate();

        suiviActif = false;
        centrageActif = false;
        premierePositionEnAttente = false;

        actualiserBoutonLocalisation();

    });

    L.DomEvent.disableClickPropagation(bouton);

    return bouton;
};

boutonLocalisation.addTo(map);


// ============================================================
// 4. BOUTON PLEIN ÉCRAN
// ============================================================

let boutonPleinEcranElement = null;

function actualiserBoutonPleinEcran() {

    if (!boutonPleinEcranElement) return;

    const actif =
        document.fullscreenElement === map.getContainer();

    boutonPleinEcranElement.classList.toggle(
        "plein-ecran-actif",
        actif
    );

    boutonPleinEcranElement.title = actif
        ? "Quitter le plein écran"
        : "Afficher la carte en plein écran";

    boutonPleinEcranElement.setAttribute(
        "aria-label",
        boutonPleinEcranElement.title
    );
}

const boutonPleinEcran = L.control({
    position: "bottomright"
});

boutonPleinEcran.onAdd = function () {

    const bouton = L.DomUtil.create(
        "button",
        "patrimoine-bouton-accueil patrimoine-plein-ecran"
    );

    bouton.type = "button";

    bouton.innerHTML = `
        <svg viewBox="0 0 24 24"
             width="19"
             height="19"
             fill="none"
             stroke="currentColor"
             stroke-width="1.8"
             stroke-linecap="round"
             stroke-linejoin="round">
            <path d="M8 3H3v5"></path>
            <path d="M16 3h5v5"></path>
            <path d="M21 16v5h-5"></path>
            <path d="M3 16v5h5"></path>
        </svg>
    `;

    boutonPleinEcranElement = bouton;

    actualiserBoutonPleinEcran();

    bouton.addEventListener("click", async function () {

        const appareilMobile =
            /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

        if (appareilMobile) {

            window.open(window.location.href, "_blank");
            return;

        }

        const conteneurCarte = map.getContainer();

        try {

            if (document.fullscreenElement) {

                await document.exitFullscreen();

            } else {

                await conteneurCarte.requestFullscreen();

            }

        } catch (erreur) {

            console.error(
                "Impossible de modifier le mode plein écran :",
                erreur
            );

        }

    });

    L.DomEvent.disableClickPropagation(bouton);

    return bouton;
};

boutonPleinEcran.addTo(map);


document.addEventListener("fullscreenchange", function () {

    actualiserBoutonPleinEcran();

    requestAnimationFrame(function () {
        map.invalidateSize();
    });

});


// ============================================================
// 5. GESTION DU SUIVI GPS
// ============================================================

map.on("dragstart", function () {

    if (suiviActif && centrageActif) {

        centrageActif = false;

        actualiserBoutonLocalisation();

    }

});


map.on("locationfound", function (e) {

    // Première position obtenue
    if (premierePositionEnAttente && centrageActif) {

        map.setView(
            e.latlng,
            Math.max(map.getZoom(), 16)
        );

        premierePositionEnAttente = false;

    }

    // Cercle de précision
    if (cerclePrecision) {

        cerclePrecision.setLatLng(e.latlng);
        cerclePrecision.setRadius(e.accuracy);

    } else {

        cerclePrecision = L.circle(e.latlng, {
            radius: e.accuracy,
            color: "#1976D2",
            fillColor: "#1976D2",
            fillOpacity: 0.12,
            weight: 1.5
        }).addTo(map);

    }

    // Point de position
    if (marqueurPosition) {

        marqueurPosition.setLatLng(e.latlng);

    } else {

        marqueurPosition = L.circleMarker(e.latlng, {
            radius: 8,
            color: "#FFFFFF",
            weight: 3,
            fillColor: "#1976D2",
            fillOpacity: 1
        }).addTo(map);

        marqueurPosition.bindTooltip("Votre position");

    }

    // Recentrage automatique
    if (suiviActif && centrageActif && !premierePositionEnAttente) {

        map.panTo(e.latlng, {
            animate: true,
            duration: 0.5
        });

    }

});


map.on("locationerror", function (e) {

    let message = "Erreur inconnue.";

    if (e.code === 1) {

        message =
            "Accès à la localisation refusé. Vérifiez les autorisations du navigateur.";

    } else if (e.code === 2) {

        message =
            "Position indisponible. Vérifiez que la localisation est activée.";

    } else if (e.code === 3) {

        message =
            "Délai dépassé. Impossible d'obtenir votre position à temps.";

    }

    map.stopLocate();

    suiviActif = false;
    centrageActif = false;
    premierePositionEnAttente = false;

    actualiserBoutonLocalisation();

    alert(message);

    console.warn("Erreur GPS :", e.code, e.message);

});


// ============================================================
// 6. COUCHES SWISSTOPO
// ============================================================

const fondCarte = L.tileLayer.wms(
    "https://wms.geo.admin.ch/",
    {
        layers: "ch.swisstopo.pixelkarte-farbe",
        format: "image/jpeg",
        transparent: false,
        version: "1.3.0",
        attribution: "© swisstopo - Carte nationale (couleur)"
    }
);

const fondCarteNB = L.tileLayer.wms(
    "https://wms.geo.admin.ch/",
    {
        layers: "ch.swisstopo.pixelkarte-grau",
        format: "image/jpeg",
        transparent: false,
        version: "1.3.0",
        attribution: "© swisstopo - Carte nationale (gris)"
    }
);

const orthophoto = L.tileLayer.wms(
    "https://wms.geo.admin.ch/",
    {
        layers: "ch.swisstopo.swissimage",
        format: "image/jpeg",
        transparent: false,
        version: "1.3.0",
        attribution: "© swisstopo - SWISSIMAGE"
    }
);

const relief = L.tileLayer.wms(
    "https://wms.geo.admin.ch/",
    {
        layers: "ch.swisstopo.swissalti3d-reliefschattierung",
        format: "image/png",
        transparent: true,
        version: "1.3.0",
        attribution: "© swisstopo - swissALTI3D"
    }
);

const geoCover = L.tileLayer.wms(
    "https://wms.geo.admin.ch/",
    {
        layers: [
            "ch.swisstopo.geologie-swissgeocover2d_bedrock",
            "ch.swisstopo.geologie-swissgeocover2d_unconsolidated",
            "ch.swisstopo.geologie-swissgeocover2d_lines",
            "ch.swisstopo.geologie-swissgeocover2d_tecto_lines",
            "ch.swisstopo.geologie-swissgeocover2d_points",
            "ch.swisstopo.geologie-swissgeocover2d_surfaces"
        ].join(","),
        format: "image/png",
        transparent: true,
        version: "1.3.0",
        attribution: "© swisstopo - swissGEOCOVER2D"
    }
);

// Orthophoto par défaut
orthophoto.addTo(map);


// ============================================================
// 7. NORMALISATION ET DÉTERMINATION DE L'ÉTAT
// ============================================================

function normaliser(texte) {

    return String(texte ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}


function extraireTexte(valeur) {

    if (valeur === null || valeur === undefined) {
        return "";
    }

    if (Array.isArray(valeur)) {
        return valeur.map(extraireTexte).join(" ");
    }

    if (typeof valeur === "object") {

        if (valeur.value !== undefined) {
            return extraireTexte(valeur.value);
        }

        if (valeur.name !== undefined) {
            return extraireTexte(valeur.name);
        }

        return "";
    }

    return String(valeur);
}


function determinerEtat(station) {

    const champEtat =
        colonnes.active || "Active";

    const valeurBrute = station[champEtat];

    const valeur = normaliser(
        extraireTexte(valeurBrute)
    );

    // Valeurs indiquant une station inactive
    if (
        valeur.includes("inactif") ||
        valeur.includes("inactive") ||
        valeur === "false" ||
        valeur === "non" ||
        valeur === "no" ||
        valeur === "0"
    ) {
        return "Inactif";
    }

    // Valeurs indiquant une station active
    if (
        valeur.includes("actif") ||
        valeur.includes("active") ||
        valeur === "true" ||
        valeur === "oui" ||
        valeur === "yes" ||
        valeur === "1"
    ) {
        return "Actif";
    }

    // Valeur de remplacement définie dans la configuration
    return config.etatParDefaut || "Actif";
}


// ============================================================
// 8. CRÉATION DES MARQUEURS
// ============================================================

function tailleSymboleSelonZoom(zoom) {

    const tailleMin = 11;
    const tailleMax = 30;

    const taille = tailleMin * Math.pow(1.13, zoom - 8);

    return Math.round(
        Math.max(
            tailleMin,
            Math.min(tailleMax, taille)
        )
    );
}


function creerIcone(station, etat) {

    const couleur =
        couleursEtat[etat] || "#808080";

    const taille = tailleSymboleSelonZoom(map.getZoom());

    return L.divIcon({

        className: "sonde-marqueur",

        html: `
            <div style="
                width: ${taille}px;
                height: ${taille}px;
                border-radius: 50%;
                background-color: ${couleur};
                border: 2px solid #FFFFFF;
                box-shadow: 0 1px 4px rgba(0,0,0,0.45);
            "></div>
        `,

        iconSize: [taille, taille],

        iconAnchor: [
            taille / 2,
            taille / 2
        ]

    });
}


// ============================================================
// 9. PROTECTION DU HTML
// ============================================================

function echapperHTML(texte) {

    return String(texte ?? "").replace(
        /[&<>"']/g,
        caractere => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[caractere]
    );
}


// ============================================================
// 10. FORMATAGE DES DATES
// ============================================================

function formaterDate(date) {

    if (!date) return "";

    const correspondance = String(date).match(
        /^(\d{4})-(\d{2})-(\d{2})/
    );

    if (!correspondance) {
        return String(date);
    }

    return `${correspondance[3]}.${correspondance[2]}.${correspondance[1]}`;
}


// ============================================================
// 11. FICHE D'INFORMATION D'UNE STATION
// ============================================================

function creerPopup(station, etat) {

    const nom =
        station[colonnes.nom] || "Station sans nom";


    function valeur(nomChamp) {

        const v = station[nomChamp];

        if (
            v === undefined ||
            v === null ||
            v === ""
        ) {
            return null;
        }

        return v;
    }


    function afficherValeur(v) {

        if (
            v === null ||
            v === undefined ||
            v === ""
        ) {
            return "—";
        }

        if (Array.isArray(v)) {

            return v
                .map(afficherValeur)
                .join(", ");

        }

        if (typeof v === "object") {

            // Pièces jointes Baserow
            if (
                v.url &&
                /^https?:\/\//i.test(v.url)
            ) {

                const nomFichier = echapperHTML(
                    v.name || "Ouvrir le fichier"
                );

                const url = echapperHTML(v.url);

                return `
                    <a href="${url}"
                       target="_blank"
                       rel="noopener noreferrer">
                        ${nomFichier}
                    </a>
                `;
            }

            if (v.value !== undefined) {
                return afficherValeur(v.value);
            }

            return echapperHTML(
                JSON.stringify(v)
            );
        }

        return echapperHTML(String(v));
    }


    const dateActualisation = formaterDate(
        station["date_actualisation"]
    );

    const titre = dateActualisation
        ? `${nom} - état au ${dateActualisation}`
        : nom;


    // Champs définis dans configurations.json
    const champs = config.champsPopup || [];

    let tableau = "";

    champs.forEach((champ, index) => {

        const nomChamp = colonnes[champ.cle];

        if (!nomChamp) return;

        const v = valeur(nomChamp);

        if (v === null) return;

        const classe = index % 2 === 0
            ? "patrimoine-popup-pair"
            : "patrimoine-popup-impair";

        tableau += `
            <tr class="${classe}">
                <td>${echapperHTML(champ.libelle)}</td>
                <td>${afficherValeur(v)}</td>
            </tr>
        `;
    });


    return `

        <div class="patrimoine-popup">

            <h3>${echapperHTML(titre)}</h3>

            <div class="patrimoine-popup-actions">

                <button
                    type="button"
                    class="patrimoine-popup-zoom"
                    title="Zoomer sur la station"
                    aria-label="Zoomer sur la station"
                >

                    <svg class="patrimoine-popup-zoom-icone"
                         viewBox="0 0 24 24"
                         width="18"
                         height="18"
                         fill="none"
                         stroke="currentColor"
                         stroke-width="2"
                         stroke-linecap="round">

                        <circle cx="10.5" cy="10.5" r="6.5"></circle>
                        <path d="M15.5 15.5L21 21"></path>
                        <path d="M10.5 7.5V13.5M7.5 10.5H13.5"></path>

                    </svg>

                    Zoom sur la station

                </button>


                <div class="patrimoine-popup-actions-gauche">

                    <button
                        type="button"
                        class="patrimoine-popup-ancrer"
                        title="Ancrer la fiche"
                        aria-label="Ancrer la fiche"
                    >

                        <svg viewBox="0 0 24 24"
                             width="17"
                             height="17"
                             fill="none"
                             stroke="currentColor"
                             stroke-width="1.8"
                             stroke-linecap="round"
                             stroke-linejoin="round">

                            <path d="M12 22V12"></path>
                            <path d="M5 3h14l-2 6H7L5 3z"></path>
                            <path d="M8 9l-2 3h12l-2-3"></path>

                        </svg>

                    </button>


                    <button
                        type="button"
                        class="patrimoine-popup-toggle"
                        title="Réduire la fiche"
                        aria-label="Réduire la fiche"
                    >

                        <svg viewBox="0 0 24 24"
                             width="17"
                             height="17"
                             fill="none"
                             stroke="currentColor"
                             stroke-width="2"
                             stroke-linecap="round"
                             stroke-linejoin="round">

                            <path d="M6 14l6-6 6 6"></path>

                        </svg>

                    </button>


                    <button
                        type="button"
                        class="patrimoine-popup-fermer"
                        title="Fermer la fiche"
                        aria-label="Fermer la fiche"
                    >

                        <svg viewBox="0 0 24 24"
                             width="17"
                             height="17"
                             fill="none"
                             stroke="currentColor"
                             stroke-width="2"
                             stroke-linecap="round">

                            <path d="M18 6L6 18M6 6l12 12"></path>

                        </svg>

                    </button>

                </div>

            </div>


            <div class="patrimoine-popup-separateur"></div>


            <div class="patrimoine-popup-table-wrap">

                <table class="patrimoine-popup-table">
                    <tbody>
                        ${tableau}
                    </tbody>
                </table>

            </div>

        </div>

    `;
}


// ============================================================
// 12. COMMANDES DE LA FICHE
// ============================================================

function activerCommandesPopup(
    popup,
    latlng,
    marqueur
) {

    const fiche = popup.querySelector(
        ".patrimoine-popup"
    );

    if (!fiche) return;


    function lierCommandes(element, estAncree = false) {

        const tableau = element.querySelector(
            ".patrimoine-popup-table-wrap"
        );

        const boutonZoom = element.querySelector(
            ".patrimoine-popup-zoom"
        );

        const boutonAncrer = element.querySelector(
            ".patrimoine-popup-ancrer"
        );

        const boutonToggle = element.querySelector(
            ".patrimoine-popup-toggle"
        );

        const boutonFermer = element.querySelector(
            ".patrimoine-popup-fermer"
        );


        if (
            !tableau ||
            !boutonZoom ||
            !boutonAncrer ||
            !boutonToggle ||
            !boutonFermer
        ) {
            return;
        }


        function actualiserEtat(repliee) {

            tableau.classList.toggle(
                "patrimoine-popup-replie",
                repliee
            );

            tableau.style.display = repliee
                ? "none"
                : "";

            marqueur._ficheRepliee = repliee;

            if (estAncree) {
                element.style.height = repliee
                    ? "auto"
                    : "66vh";
            }

            actualiserIconeToggle();
        }


        function actualiserIconeToggle() {

            const repliee = tableau.classList.contains(
                "patrimoine-popup-replie"
            );

            boutonToggle.innerHTML = repliee

                ? `
                    <svg viewBox="0 0 24 24"
                         width="17"
                         height="17"
                         fill="none"
                         stroke="currentColor"
                         stroke-width="2"
                         stroke-linecap="round"
                         stroke-linejoin="round">
                        <path d="M6 10l6 6 6-6"></path>
                    </svg>
                `

                : `
                    <svg viewBox="0 0 24 24"
                         width="17"
                         height="17"
                         fill="none"
                         stroke="currentColor"
                         stroke-width="2"
                         stroke-linecap="round"
                         stroke-linejoin="round">
                        <path d="M6 14l6-6 6 6"></path>
                    </svg>
                `;

            boutonToggle.title = repliee
                ? "Développer la fiche"
                : "Réduire la fiche";
        }


        actualiserEtat(!!marqueur._ficheRepliee);


        // Réduire / développer
        boutonToggle.addEventListener("click", function (e) {

            e.preventDefault();
            e.stopPropagation();

            const repliee = !tableau.classList.contains(
                "patrimoine-popup-replie"
            );

            actualiserEtat(repliee);

        });


        // Zoom
        boutonZoom.addEventListener("click", function () {

            map.setView(
                latlng,
                Math.max(map.getZoom(), 17)
            );

        });


        // Ancrer / désancrer
        boutonAncrer.addEventListener("click", function () {

            if (estAncree) {

                marqueur._ficheRepliee =
                    tableau.classList.contains(
                        "patrimoine-popup-replie"
                    );

                element.remove();

                marqueur.openPopup();

                return;
            }


            // Supprimer une fiche précédemment ancrée
            document.querySelectorAll(
                ".patrimoine-popup-ancree"
            ).forEach(function (ancienneFiche) {
                ancienneFiche.remove();
            });


            const copie = element.cloneNode(true);

            copie.classList.add(
                "patrimoine-popup-ancree"
            );

            map.getContainer().appendChild(copie);

            map.closePopup();

            lierCommandes(copie, true);

        });


        // Fermer
        boutonFermer.addEventListener("click", function () {

            if (estAncree) {
                element.remove();
            } else {
                map.closePopup();
            }

        });

    }

    lierCommandes(fiche);
}


// ============================================================
// 13. ÉTIQUETTES DES STATIONS
// ============================================================

function ajouterEtiquette(marqueur, nom) {

    marqueur.bindTooltip(
        nom || "Station sans nom",
        {
            permanent: false,
            direction: "top",
            offset: [0, -14],
            opacity: 1,
            className: "patrimoine-etiquette",
            interactive: false
        }
    );

}


// ============================================================
// 14. FILTRES ACTIF / INACTIF
// ============================================================

const etatsSelectionnes = new Set(etatsLieux);

const marqueursStations = [];


function appliquerFiltres() {

    marqueursStations.forEach(element => {

        const etatVisible = etatsSelectionnes.has(
            element.etat
        );

        if (
            etatVisible &&
            !map.hasLayer(element.marqueur)
        ) {

            element.marqueur.addTo(map);

        }

        if (
            !etatVisible &&
            map.hasLayer(element.marqueur)
        ) {

            map.removeLayer(element.marqueur);

        }

    });

    actualiserEtiquettes();

}


// Actualiser la taille des marqueurs lors du zoom
map.on("zoomend", function () {

    marqueursStations.forEach(element => {

        element.marqueur.setIcon(
            creerIcone(element.station, element.etat)
        );

    });

});


// ============================================================
// 15. DÉTECTION DES CHEVAUCHEMENTS DES ÉTIQUETTES
// ============================================================

function rectanglesSeChevauchent(a, b) {

    return !(
        a.right <= b.left ||
        a.left >= b.right ||
        a.bottom <= b.top ||
        a.top >= b.bottom
    );

}


function mesurerTexte(texte) {

    const canvas = mesurerTexte.canvas ||
        (mesurerTexte.canvas = document.createElement("canvas"));

    const contexte = canvas.getContext("2d");

    contexte.font = "600 11px Arial";

    return contexte.measureText(texte).width;

}


function actualiserEtiquettes() {

    if (!map || !map.getSize()) return;

    requestAnimationFrame(() => {

        const tailleCarte = map.getSize();

        const candidats = marqueursStations

            .filter(element =>
                map.hasLayer(element.marqueur)
            )

            .map(element => {

                const point = map.latLngToContainerPoint(
                    element.marqueur.getLatLng()
                );

                const nom = element.nom || "Station sans nom";

                const largeur = mesurerTexte(nom) + 8;

                const hauteur = 17;

                const rectangle = {

                    left: point.x - largeur / 2,
                    right: point.x + largeur / 2,
                    top: point.y - 34,
                    bottom: point.y - 34 + hauteur

                };

                return {

                    element,
                    rectangle,
                    longueur: nom.length

                };

            })

            .sort((a, b) =>
                a.longueur - b.longueur
            );


        const rectanglesAcceptes = [];

        const marge = 3;


        candidats.forEach(candidat => {

            const r = candidat.rectangle;


            const dansCarte =

                r.left >= 0 &&
                r.right <= tailleCarte.x &&
                r.top >= 0 &&
                r.bottom <= tailleCarte.y;


            if (!dansCarte) {

                candidat.element.marqueur.closeTooltip();

                return;

            }


            const rectangleAvecMarge = {

                left: r.left - marge,
                right: r.right + marge,
                top: r.top - marge,
                bottom: r.bottom + marge

            };


            const collision = rectanglesAcceptes.some(autre =>

                rectanglesSeChevauchent(
                    rectangleAvecMarge,
                    autre
                )

            );


            if (collision) {

                candidat.element.marqueur.closeTooltip();

            } else {

                candidat.element.marqueur.openTooltip();

                rectanglesAcceptes.push(
                    rectangleAvecMarge
                );

            }

        });

    });

}


map.on(
    "zoomend moveend resize",
    actualiserEtiquettes
);


// ============================================================
// 16. MENU DES COUCHES ET DES FILTRES
// ============================================================

const controleFiltres = L.control({
    position: "topleft"
});


controleFiltres.onAdd = function () {

    const div = L.DomUtil.create(
        "div",
        "patrimoine-menu"
    );


    div.innerHTML = `

        <button type="button"
                class="patrimoine-menu-toggle"
                aria-label="Ouvrir les couches et les filtres"
                aria-expanded="false"
                title="Couches et filtres">

            <svg viewBox="0 0 24 24"
                 width="25"
                 height="25"
                 fill="none"
                 stroke="currentColor"
                 stroke-width="1.8"
                 stroke-linecap="round"
                 stroke-linejoin="round">

                <path d="M12 3 3 8l9 5 9-5-9-5z"/>
                <path d="m3 12 9 5 9-5"/>
                <path d="m3 16 9 5 9-5"/>

            </svg>

        </button>


        <div class="patrimoine-filtres patrimoine-menu-panneau"
             style="display:none;">

            <div class="patrimoine-filtres-entete">
                <strong>Couches et filtres</strong>
            </div>


            <div class="patrimoine-filtres-contenu">

                <div class="patrimoine-section">

                    <strong>Fond de carte</strong>

                    <div class="patrimoine-options"
                         id="liste-couches">
                    </div>

                </div>


                <div class="patrimoine-section">

                    <strong>État des stations</strong>

                    <div class="patrimoine-actions">

                        <button type="button"
                                data-action="etats-tout">
                            Tout
                        </button>

                        <button type="button"
                                data-action="etats-aucun">
                            Aucun
                        </button>

                    </div>

                    <div class="patrimoine-options"
                         id="liste-etats">
                    </div>

                </div>

            </div>

        </div>

    `;


    // Ouvrir / fermer le menu
    const boutonMenu = div.querySelector(
        ".patrimoine-menu-toggle"
    );

    const panneau = div.querySelector(
        ".patrimoine-menu-panneau"
    );


    boutonMenu.addEventListener("click", () => {

        const ouvert = panneau.style.display === "none";

        panneau.style.display = ouvert
            ? "block"
            : "none";

        boutonMenu.setAttribute(
            "aria-expanded",
            ouvert
        );

    });


    // Fonds cartographiques
    const listeCouches = div.querySelector(
        "#liste-couches"
    );


    const fondsCartographiques = [

        ["Carte", fondCarte],
        ["Carte N&B", fondCarteNB],
        ["Orthophoto", orthophoto],
        ["Relief", relief],
        ["Géologie", geoCover]

    ];


    const nomGroupe =
        "fond-cartographique-" + L.stamp(map);


    fondsCartographiques.forEach(([nom, couche]) => {

        const label = document.createElement("label");

        label.className = "patrimoine-checkbox";


        const radio = document.createElement("input");

        radio.type = "radio";
        radio.name = nomGroupe;
        radio.value = nom;
        radio.checked = map.hasLayer(couche);


        radio.addEventListener("change", () => {

            if (!radio.checked) return;

            fondsCartographiques.forEach(
                ([nomFond, autreCouche]) => {

                    if (map.hasLayer(autreCouche)) {
                        map.removeLayer(autreCouche);
                    }

                }
            );

            map.addLayer(couche);

        });


        const texte = document.createElement("span");

        texte.textContent = nom;

        label.appendChild(radio);
        label.appendChild(texte);

        listeCouches.appendChild(label);

    });


    // États des stations
    const listeEtats = div.querySelector(
        "#liste-etats"
    );


    etatsLieux.forEach(etat => {

        const label = document.createElement("label");

        label.className = "patrimoine-checkbox";


        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.checked = true;
        checkbox.value = etat;


        checkbox.addEventListener("change", () => {

            if (checkbox.checked) {

                etatsSelectionnes.add(etat);

            } else {

                etatsSelectionnes.delete(etat);

            }

            appliquerFiltres();

        });


        const pastille = document.createElement("span");

        pastille.className = "patrimoine-pastille";

        pastille.style.backgroundColor =
            couleursEtat[etat] || "#808080";


        const texte = document.createElement("span");

        texte.textContent = etat;


        label.appendChild(checkbox);
        label.appendChild(pastille);
        label.appendChild(texte);

        listeEtats.appendChild(label);

    });


    // Tout afficher
    div.querySelector('[data-action="etats-tout"]')
        .addEventListener("click", () => {

            etatsLieux.forEach(etat => {
                etatsSelectionnes.add(etat);
            });

            mettreAJourCases(div);

            appliquerFiltres();

        });


    // Tout masquer
    div.querySelector('[data-action="etats-aucun"]')
        .addEventListener("click", () => {

            etatsSelectionnes.clear();

            mettreAJourCases(div);

            appliquerFiltres();

        });


    L.DomEvent.disableClickPropagation(div);

    L.DomEvent.disableScrollPropagation(div);

    return div;

};


function mettreAJourCases(div) {

    div.querySelectorAll(
        "#liste-etats input"
    ).forEach(checkbox => {

        checkbox.checked = etatsSelectionnes.has(
            checkbox.value
        );

    });

}


controleFiltres.addTo(map);


// ============================================================
// 17. CHARGEMENT DES DONNÉES DES STATIONS
// ============================================================

async function chargerStations() {

    try {

        const reponse = await fetch(
            config.fichierDonnees
        );


        if (!reponse.ok) {

            throw new Error(
                `Impossible de charger ${config.fichierDonnees}`
            );

        }


        const stations = await reponse.json();

        const limites = [];


        stations.forEach(station => {

            const latitude = Number(station.latitude);

            const longitude = Number(station.longitude);


            // Vérifier la validité des coordonnées
            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                latitude < -90 ||
                latitude > 90 ||
                longitude < -180 ||
                longitude > 180 ||
                (latitude === 0 && longitude === 0)
            ) {
                return;
            }


            const etat = determinerEtat(station);

            const nom =
                station[colonnes.nom] || "Station sans nom";


            // Créer le marqueur
            const marqueur = L.marker(

                [latitude, longitude],

                {
                    icon: creerIcone(station, etat)
                }

            );


            // Créer la fiche
            marqueur.bindPopup(
                creerPopup(station, etat),
                {
                    maxWidth: 420,
                    minWidth: 280,
                    autoPan: true
                }
            );


            marqueur.on("popupopen", function (e) {

                activerCommandesPopup(
                    e.popup.getElement(),
                    marqueur.getLatLng(),
                    marqueur
                );

            });


            // Ajouter l'étiquette
            ajouterEtiquette(
                marqueur,
                nom
            );


            // Enregistrer la station
            marqueursStations.push({

                marqueur,
                etat,
                nom,
                station

            });


            // Afficher selon les filtres
            if (etatsSelectionnes.has(etat)) {

                marqueur.addTo(map);

            }


            limites.push([
                latitude,
                longitude
            ]);

        });


        // Adapter la vue à toutes les stations
        if (limites.length > 0) {

            const optionsVue = {

                padding: [30, 30],

                maxZoom: 12

            };


            map.fitBounds(
                limites,
                optionsVue
            );


            vueInitiale = {

                bounds: L.latLngBounds(limites),

                options: optionsVue

            };

        }


        actualiserEtiquettes();


        console.log(
            `${marqueursStations.length} stations chargées.`
        );


    } catch (erreur) {

        console.error(
            "Erreur lors du chargement des stations :",
            erreur
        );

    }

}


// ============================================================
// 18. LANCEMENT
// ============================================================

chargerStations();


    } catch (erreur) {

        console.error(
            "Erreur lors de l'initialisation de la carte :",
            erreur
        );

    }

})();
