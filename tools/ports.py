"""Main sea ports per country, for tools/build_trade.py: "ISO: name lon lat; name lon lat". The route drawn between two countries is the
shortest one between any of their ports. A landlocked country uses the port its trade mostly goes through (GATE)."""

_P = """
USA: Houston -94.9 29.4; New York -74.0 40.5; Los Angeles -118.2 33.7; New Orleans -89.4 29.0; Seattle -122.4 47.6; Savannah -80.9 32.0
CAN: Vancouver -123.2 49.3; Montreal -73.5 45.5; Halifax -63.5 44.6; Prince Rupert -130.4 54.2
MEX: Veracruz -96.1 19.2; Manzanillo -104.3 19.0; Coatzacoalcos -94.4 18.2
GTM: Puerto Quetzal -90.8 13.9; Puerto Barrios -88.6 15.7
BLZ: Belize City -88.2 17.5
HND: Puerto Cortes -87.9 15.9
SLV: Acajutla -89.8 13.6
NIC: Corinto -87.2 12.5
CRI: Limon -83.0 10.0; Caldera -84.7 9.9
PAN: Colon -79.9 9.4; Balboa -79.6 8.9
CUB: Havana -82.4 23.2
JAM: Kingston -76.8 17.9
HTI: Port-au-Prince -72.4 18.6
DOM: Caucedo -69.6 18.4
BHS: Freeport -78.8 26.5
PRI: San Juan -66.1 18.5
TTO: Point Fortin -61.7 10.2
COL: Cartagena -75.6 10.4; Buenaventura -77.1 3.9; Covenas -75.7 9.5
VEN: Jose -64.9 10.1; Maracaibo -71.6 11.0
GUY: Georgetown -58.2 6.9
SUR: Paramaribo -55.1 5.9
ECU: Guayaquil -80.0 -2.7; Esmeraldas -79.7 1.0
PER: Callao -77.2 -12.0; Matarani -72.1 -17.0
CHL: San Antonio -71.6 -33.6; Antofagasta -70.4 -23.6
BRA: Santos -46.3 -24.0; Tubarao -40.2 -20.3; Sao Luis -44.4 -2.5; Paranagua -48.4 -25.6; Rio de Janeiro -43.1 -23.0
URY: Montevideo -56.2 -35.0
ARG: Buenos Aires -58.3 -34.6; Rosario -60.6 -33.0; Bahia Blanca -62.2 -38.9
GBR: Felixstowe 1.4 51.9; Immingham -0.1 53.6; Southampton -1.4 50.8
IRL: Dublin -6.1 53.3; Cork -8.3 51.8
ISL: Reykjavik -21.9 64.2
NOR: Bergen 5.2 60.4; Narvik 17.4 68.4; Mongstad 5.0 60.8
SWE: Gothenburg 11.8 57.7; Lulea 22.2 65.6; Stockholm 18.3 59.3
FIN: Helsinki 25.0 60.1; Kokkola 23.0 63.9
DNK: Aarhus 10.3 56.1; Fredericia 9.8 55.6
EST: Tallinn 24.8 59.5
LVA: Riga 24.0 57.0
LTU: Klaipeda 21.1 55.7
POL: Gdansk 18.7 54.4
DEU: Hamburg 9.9 53.5; Wilhelmshaven 8.2 53.6
NLD: Rotterdam 4.0 52.0
BEL: Antwerp 4.3 51.3; Zeebrugge 3.2 51.4
FRA: Le Havre 0.1 49.5; Marseille 5.0 43.4; Dunkirk 2.2 51.0
ESP: Algeciras -5.4 36.1; Valencia -0.3 39.4; Barcelona 2.2 41.3; Bilbao -3.1 43.4
PRT: Sines -8.9 37.9; Lisbon -9.2 38.7
ITA: Genoa 8.9 44.4; Trieste 13.7 45.6; Taranto 17.2 40.5; Augusta 15.2 37.2
MLT: Marsaxlokk 14.5 35.8
SVN: Koper 13.7 45.6
HRV: Rijeka 14.4 45.3
MNE: Bar 19.1 42.1
ALB: Durres 19.4 41.3
GRC: Piraeus 23.6 37.9; Thessaloniki 22.9 40.6
BGR: Varna 27.9 43.2
ROU: Constanta 28.7 44.1
UKR: Odesa 30.8 46.4
RUS: Novorossiysk 37.8 44.7; Primorsk 28.7 60.3; Kozmino 133.0 42.7; Murmansk 33.0 69.0; Saint Petersburg 30.2 59.9; Sabetta 72.1 71.3
GEO: Poti 41.6 42.1; Batumi 41.6 41.6
TUR: Istanbul 28.7 41.0; Mersin 34.6 36.8; Izmir 26.9 38.5; Ceyhan 35.9 36.9
CYP: Limassol 33.0 34.6
SYR: Latakia 35.8 35.5
LBN: Beirut 35.5 33.9
ISR: Haifa 35.0 32.8; Ashdod 34.6 31.8; Eilat 35.0 29.5
JOR: Aqaba 35.0 29.5
EGY: Alexandria 29.8 31.2; Damietta 31.8 31.5; Ain Sokhna 32.4 29.6
LBY: Es Sider 18.4 30.6; Tripoli 13.2 32.9
TUN: Rades 10.3 36.8
DZA: Arzew -0.3 35.8; Algiers 3.1 36.8; Skikda 6.9 36.9
MAR: Tanger Med -5.5 35.9; Casablanca -7.6 33.6; Jorf Lasfar -8.6 33.1
MRT: Nouadhibou -17.0 20.9
SEN: Dakar -17.4 14.7
GMB: Banjul -16.6 13.4
GNB: Bissau -15.6 11.9
GIN: Kamsar -14.6 10.6; Conakry -13.7 9.5
SLE: Freetown -13.2 8.5
LBR: Monrovia -10.8 6.3; Buchanan -10.1 5.9
CIV: Abidjan -4.0 5.3; San Pedro -6.6 4.7
GHA: Tema 0.0 5.6; Takoradi -1.7 4.9
TGO: Lome 1.3 6.1
BEN: Cotonou 2.4 6.3
NGA: Bonny 7.2 4.4; Lagos 3.4 6.4
CMR: Douala 9.6 3.9; Kribi 9.9 2.9
GNQ: Malabo 8.8 3.8
GAB: Port-Gentil 8.8 -0.7; Libreville 9.4 0.4
COG: Pointe-Noire 11.8 -4.8
COD: Matadi 12.3 -6.0
AGO: Luanda 13.2 -8.8; Lobito 13.5 -12.3
NAM: Walvis Bay 14.5 -22.9
ZAF: Durban 31.1 -29.9; Saldanha 18.0 -33.0; Richards Bay 32.1 -28.8; Cape Town 18.4 -33.9
MOZ: Maputo 32.6 -26.0; Beira 34.9 -19.8; Nacala 40.7 -14.5
MDG: Toamasina 49.4 -18.1
MUS: Port Louis 57.5 -20.1
TZA: Dar es Salaam 39.3 -6.8
KEN: Mombasa 39.7 -4.1
SOM: Mogadishu 45.3 2.0
Q34754: Berbera 45.0 10.4
DJI: Djibouti 43.1 11.6
ERI: Massawa 39.5 15.6
SDN: Port Sudan 37.2 19.6
YEM: Aden 45.0 12.8; Hodeidah 42.9 14.8
SAU: Ras Tanura 50.2 26.7; Yanbu 38.0 24.1; Jeddah 39.1 21.5; Jubail 49.7 27.1
OMN: Sohar 56.6 24.5; Salalah 54.0 16.9; Muscat 58.6 23.7
ARE: Jebel Ali 55.0 25.0; Ruwais 52.7 24.2
QAT: Ras Laffan 51.6 25.9
BHR: Sitra 50.7 26.2
KWT: Mina al Ahmadi 48.2 29.1
IRQ: Basra 48.8 29.7
IRN: Kharg Island 50.3 29.2; Bandar Abbas 56.2 27.1
PAK: Karachi 67.0 24.8
IND: Mumbai 72.9 18.9; Mundra 69.7 22.7; Chennai 80.3 13.1; Paradip 86.7 20.3; Visakhapatnam 83.3 17.7
LKA: Colombo 79.8 6.9
BGD: Chittagong 91.8 22.3
MMR: Yangon 96.2 16.7
THA: Laem Chabang 100.9 13.1
KHM: Sihanoukville 103.5 10.6
VNM: Ho Chi Minh City 107.0 10.5; Haiphong 106.8 20.8
MYS: Port Klang 101.3 3.0; Bintulu 113.0 3.3; Johor 103.5 1.4
SGP: Singapore 103.8 1.2
BRN: Muara 115.1 5.0
IDN: Jakarta 106.9 -6.1; Surabaya 112.7 -7.2; Balikpapan 116.8 -1.3; Samarinda 117.6 -0.6; Dumai 101.5 1.7; Morowali 122.2 -2.8
PHL: Manila 120.9 14.6; Davao 125.7 7.1; Surigao 125.5 9.8
TLS: Dili 125.6 -8.5
PNG: Port Moresby 147.1 -9.5; Lae 147.0 -6.7
AUS: Port Hedland 118.6 -20.3; Dampier 116.7 -20.6; Newcastle 151.8 -32.9; Gladstone 151.3 -23.8; Melbourne 144.9 -38.0; Sydney 151.2 -34.0; Fremantle 115.7 -32.1; Hay Point 149.3 -21.3
NZL: Tauranga 176.2 -37.6; Auckland 174.8 -36.8; Lyttelton 172.7 -43.6
FJI: Suva 178.4 -18.1
NCL: Noumea 166.4 -22.3
SLB: Honiara 160.0 -9.4
VUT: Port Vila 168.3 -17.8
CHN: Shanghai 122.0 31.0; Ningbo 121.9 29.9; Shenzhen 114.2 22.5; Qingdao 120.3 36.0; Tianjin 117.8 38.9; Dalian 121.7 38.9
HKG: Hong Kong 114.1 22.3
TWN: Kaohsiung 120.3 22.6; Taichung 120.5 24.3; Taipei 121.4 25.2
KOR: Busan 129.0 35.1; Ulsan 129.4 35.5; Incheon 126.6 37.5; Gwangyang 127.7 34.9
PRK: Nampo 125.4 38.7
JPN: Yokohama 139.7 35.4; Nagoya 136.8 35.0; Kobe 135.2 34.6; Chiba 140.1 35.6; Kitakyushu 130.9 33.9
GRL: Nuuk -51.7 64.2
"""

# landlocked: the port its trade mostly uses, as ISO:port name
GATE = dict(x.split("=") for x in """
KAZ=RUS:Novorossiysk UZB=GEO:Poti TKM=GEO:Poti KGZ=CHN:Shanghai TJK=IRN:Bandar_Abbas AZE=TUR:Ceyhan ARM=GEO:Poti MNG=CHN:Tianjin
BOL=CHL:Antofagasta PRY=ARG:Buenos_Aires ZMB=TZA:Dar_es_Salaam ZWE=MOZ:Beira BWA=ZAF:Durban MWI=MOZ:Nacala LSO=ZAF:Durban SWZ=ZAF:Durban
ETH=DJI:Djibouti UGA=KEN:Mombasa RWA=TZA:Dar_es_Salaam BDI=TZA:Dar_es_Salaam SSD=SDN:Port_Sudan TCD=CMR:Douala CAF=CMR:Douala NER=BEN:Cotonou
MLI=SEN:Dakar BFA=CIV:Abidjan NPL=IND:Paradip BTN=IND:Paradip LAO=THA:Laem_Chabang AFG=PAK:Karachi CHE=NLD:Rotterdam LUX=BEL:Antwerp
AUT=SVN:Koper SVK=POL:Gdansk HUN=SVN:Koper CZE=DEU:Hamburg SRB=MNE:Bar MKD=GRC:Thessaloniki XKS=ALB:Durres BIH=HRV:Rijeka MDA=ROU:Constanta BLR=LTU:Klaipeda
""".split())

PORTS = {}
for line in _P.strip().splitlines():
    iso, rest = line.split(": ")
    PORTS[iso] = []
    for p in rest.split("; "):
        n, x, y = p.rsplit(" ", 2)
        PORTS[iso].append((n, float(x), float(y)))
