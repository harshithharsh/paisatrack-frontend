/**
 * Every currency the app knows (same table as the phone app's src/core/currencyData.ts): ISO code, name, the symbol shown before amounts (the code itself when a symbol would be
 * unclear) and how many decimals it uses. Same codes as the backend's domain/currencies.ts. No imports, so the money
 * formatter can use it anywhere.
 */
const TABLE = `
AED|UAE dirham|AED |2
AFN|Afghan afghani|AFN |2
ALL|Albanian lek|ALL |2
AMD|Armenian dram|AMD |2
ANG|Netherlands Antillean guilder|ANG |2
AOA|Angolan kwanza|AOA |2
ARS|Argentine peso|ARS |2
AUD|Australian dollar|A$|2
AWG|Aruban florin|AWG |2
AZN|Azerbaijani manat|AZN |2
BAM|Bosnia-Herzegovina mark|BAM |2
BBD|Barbadian dollar|BBD |2
BDT|Bangladeshi taka|৳|2
BGN|Bulgarian lev|BGN |2
BHD|Bahraini dinar|BHD |3
BIF|Burundian franc|BIF |0
BMD|Bermudan dollar|BMD |2
BND|Brunei dollar|BND |2
BOB|Bolivian boliviano|BOB |2
BRL|Brazilian real|R$|2
BSD|Bahamian dollar|BSD |2
BTN|Bhutanese ngultrum|BTN |2
BWP|Botswanan pula|BWP |2
BYN|Belarusian ruble|BYN |2
BZD|Belize dollar|BZD |2
CAD|Canadian dollar|C$|2
CDF|Congolese franc|CDF |2
CHF|Swiss franc|CHF |2
CLP|Chilean peso|CLP |0
CNY|Chinese yuan|CN¥|2
COP|Colombian peso|COP |2
CRC|Costa Rican colón|CRC |2
CUP|Cuban peso|CUP |2
CVE|Cape Verdean escudo|CVE |2
CZK|Czech koruna|CZK |2
DJF|Djiboutian franc|DJF |0
DKK|Danish krone|DKK |2
DOP|Dominican peso|DOP |2
DZD|Algerian dinar|DZD |2
EGP|Egyptian pound|EGP |2
ERN|Eritrean nakfa|ERN |2
ETB|Ethiopian birr|ETB |2
EUR|Euro|€|2
FJD|Fijian dollar|FJD |2
FKP|Falkland Islands pound|FKP |2
GBP|British pound|£|2
GEL|Georgian lari|GEL |2
GHS|Ghanaian cedi|GHS |2
GIP|Gibraltar pound|GIP |2
GMD|Gambian dalasi|GMD |2
GNF|Guinean franc|GNF |0
GTQ|Guatemalan quetzal|GTQ |2
GYD|Guyanaese dollar|GYD |2
HKD|Hong Kong dollar|HK$|2
HNL|Honduran lempira|HNL |2
HTG|Haitian gourde|HTG |2
HUF|Hungarian forint|HUF |2
IDR|Indonesian rupiah|Rp |2
ILS|Israeli new shekel|₪|2
INR|Indian rupee|₹|2
IQD|Iraqi dinar|IQD |3
IRR|Iranian rial|IRR |2
ISK|Icelandic króna|ISK |0
JMD|Jamaican dollar|JMD |2
JOD|Jordanian dinar|JOD |3
JPY|Japanese yen|¥|0
KES|Kenyan shilling|KES |2
KGS|Kyrgystani som|KGS |2
KHR|Cambodian riel|KHR |2
KMF|Comorian franc|KMF |0
KRW|South Korean won|₩|0
KWD|Kuwaiti dinar|KWD |3
KYD|Cayman Islands dollar|KYD |2
KZT|Kazakhstani tenge|KZT |2
LAK|Laotian kip|LAK |2
LBP|Lebanese pound|LBP |2
LKR|Sri Lankan rupee|LKR |2
LRD|Liberian dollar|LRD |2
LSL|Lesotho loti|LSL |2
LYD|Libyan dinar|LYD |3
MAD|Moroccan dirham|MAD |2
MDL|Moldovan leu|MDL |2
MGA|Malagasy ariary|MGA |2
MKD|Macedonian denar|MKD |2
MMK|Myanmar kyat|MMK |2
MNT|Mongolian tugrik|MNT |2
MOP|Macanese pataca|MOP |2
MRU|Mauritanian ouguiya|MRU |2
MUR|Mauritian rupee|MUR |2
MVR|Maldivian rufiyaa|MVR |2
MWK|Malawian kwacha|MWK |2
MXN|Mexican peso|MX$|2
MYR|Malaysian ringgit|RM |2
MZN|Mozambican metical|MZN |2
NAD|Namibian dollar|NAD |2
NGN|Nigerian naira|₦|2
NIO|Nicaraguan córdoba|NIO |2
NOK|Norwegian krone|NOK |2
NPR|Nepalese rupee|NPR |2
NZD|New Zealand dollar|NZ$|2
OMR|Omani rial|OMR |3
PAB|Panamanian balboa|PAB |2
PEN|Peruvian sol|PEN |2
PGK|Papua New Guinean kina|PGK |2
PHP|Philippine peso|₱|2
PKR|Pakistani rupee|PKR |2
PLN|Polish złoty|PLN |2
PYG|Paraguayan guarani|PYG |0
QAR|Qatari riyal|QAR |2
RON|Romanian leu|RON |2
RSD|Serbian dinar|RSD |2
RUB|Russian ruble|RUB |2
RWF|Rwandan franc|RWF |0
SAR|Saudi riyal|SAR |2
SBD|Solomon Islands dollar|SBD |2
SCR|Seychellois rupee|SCR |2
SDG|Sudanese pound|SDG |2
SEK|Swedish krona|SEK |2
SGD|Singapore dollar|S$|2
SHP|St. Helena pound|SHP |2
SLE|Sierra Leonean leone|SLE |2
SOS|Somali shilling|SOS |2
SRD|Surinamese dollar|SRD |2
SSP|South Sudanese pound|SSP |2
STN|São Tomé & Príncipe dobra|STN |2
SYP|Syrian pound|SYP |2
SZL|Swazi lilangeni|SZL |2
THB|Thai baht|฿|2
TJS|Tajikistani somoni|TJS |2
TMT|Turkmenistani manat|TMT |2
TND|Tunisian dinar|TND |3
TOP|Tongan paʻanga|TOP |2
TRY|Turkish lira|TRY |2
TTD|Trinidad & Tobago dollar|TTD |2
TWD|New Taiwan dollar|NT$|2
TZS|Tanzanian shilling|TZS |2
UAH|Ukrainian hryvnia|₴|2
UGX|Ugandan shilling|UGX |0
USD|US dollar|$|2
UYU|Uruguayan peso|UYU |2
UZS|Uzbekistani som|UZS |2
VES|Venezuelan bolívar|VES |2
VND|Vietnamese dong|₫|0
VUV|Vanuatu vatu|VUV |0
WST|Samoan tala|WST |2
XAF|Central African CFA franc|FCFA |0
XCD|East Caribbean dollar|EC$|2
XOF|West African CFA franc|CFA |0
XPF|CFP franc|CFPF |0
YER|Yemeni rial|YER |2
ZAR|South African rand|R |2
ZMW|Zambian kwacha|ZMW |2
ZWL|Zimbabwean dollar|ZWL |2
`;

export interface CurrencyInfo {
  code: string;
  name: string;
  /** Put straight before the number: "₹", "S$", "€", "AED " (a code keeps its space). */
  symbol: string;
  decimals: number;
}

export const CURRENCY_INFO: CurrencyInfo[] = TABLE.trim()
  .split('\n')
  .map((row) => {
    const [code, name, symbol, decimals] = row.split('|');
    return { code, name, symbol, decimals: Number(decimals) };
  });

const BY_CODE = new Map(CURRENCY_INFO.map((c) => [c.code, c]));

/** A currency's details; an unknown code is shown as itself with 2 decimals. */
export const currencyInfo = (code: string): CurrencyInfo => BY_CODE.get(code) ?? { code, name: code, symbol: `${code} `, decimals: 2 };

/** Shown first in pickers: the ones people pick most, before the rest A–Z. */
export const POPULAR = ['INR', 'SGD', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'JPY', 'CHF', 'MYR', 'THB', 'HKD', 'SAR', 'QAR', 'NZD'];
