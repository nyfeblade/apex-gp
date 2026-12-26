import { ending, evaluate, progress } from './campaign.js'

// Speaker, subtitle, start and duration in media/story-voices.mp3, then jaw movement.
const clips = {
  early: [
    'mara',
    'Look at you. Six twelve and you’re already in the simulator.',
    0.12,
    3.9298,
    'AABGMQUVVTOHHPUSMGCFLQRRRTTQNMLKIFCAAAAAAAABCEFFGKRVSLFFFFDCEFFKSXWVVVUTSSSRLFCEEDEJPRRQPOOQRTUWXYYYXXURPQUYYWROQRSTUVWXWTPLFDEHOSUWYXWUROMNOPOMKHIKKIGCAAAAAAAA',
  ],
  seat: [
    'mara',
    'Our driver’s walked. You’re in the car for eight races.',
    4.2048,
    3.4046,
    'AADJRVWUQKHJRWXXXWVRMMPQMHEFJNQQQRRQNIDAAACDCBAAAAAAAACFIMSYZYVUVWXYYXWUSMFCEGMSUSSUUSMFFLSVTPIEKSWVTQMGCEKOQRRRPMHFEHMPOMKIFDEEDDCAAAAAAAA',
  ],
  start: [
    'mara',
    'One seat between you next year. Starting tenth today. Do we push?',
    7.7644,
    4.2424,
    'AAAEKQVYZYYVQKGFGJRWXVQJEHMNKEDEJPTUWWXXXYXXYYWURLFDEEDCHNQRQQQQQPNLJGDAAAAAAAAACDEEHPVXWUSQRSUVRJFJQTTSTSMFBACGMQOKOSTQPOONMJGCAAAAAAAAEKPQPPRQNIDBFKPRRRSPKFEEEECBAAAAAAAA',
  ],
  press: [
    'mara',
    'The press want to know about Harbour.',
    12.1618,
    2.672,
    'AAADHOUWRKEBCEGIOUWXWVVVQJFFFFDBAAAAAABGMSWZZYUPIEGMSTSRQSWYXVVWWTNHIPUVXXVQKIHHKORUWXTMHMSUTRRRQOMIEBAAAAAAA',
  ],
  sound: [
    'mara',
    'They’ve cut the sound again.',
    14.9888,
    2.092,
    'AAACEHOWZZWUQJDAABDEGLTYXRICAAABGNRSOJGGFEHOTUTTTTUUTUUPNPNIGMRUVUSQPPONLKJIGEBAAAAAAA',
  ],
  found: [
    'mara',
    'Nico, I found your Harbour radio. They’d labelled it a rain test.',
    17.2358,
    4.0307,
    'AACIPUXXWSLHNUXYXUQMHDBAAABGOUWUOGGOVWWWWWUPNRTTQMILRVXWVTPLOSROLNRSTTTSPPPPPPONMKHEBAAAAAAFNUYXQLOTXZZZYVRRWXUOKQUVTOORSRPMKMPQRRRSTUURJEFJNPPOLJHECDDDBABAAAAAAAAA',
  ],
  wet: [
    'mara',
    'Park says you can’t be trusted. It’s wet. Chase her, or leave a margin?',
    21.4215,
    4.2493,
    'AAADGGKSYZWRKECDDGMRSQMHGLNKFCCGOVWURMHKMKGDCCFMRUURMGEDCGMPOKGDCAAAAAADJRUQIGJMKKPUUUTRNJFBAAAAAAAABDGLSXXWURLGIPVZZYVQKEAAAAAEKPTVVTSRWZXUPPSTSSSSSSSSRQMHFKNMKJIGEBAAAAAA',
  ],
  split: [
    'mara',
    'Just us. Two channels. Nico, you heard the promise. Our rookie never did.',
    25.8258,
    4.6407,
    'AAACKTYXSLFDFMUWVRNKIFDEFEDBAAAAAAADHPWXUOHFHLRVVVUSQOONLJHFDDEDBAAAAAACJQVXYWQJIQXZYVSPNNNPRQOPSVWWTOIJNMHDDHMPQQPOMLLLJGEEFFECAAAAAAADKQTTSRORXZZRIEKQSSSRQQRRNKNOMIFGNTVUTUUSNHEDBAAAAAAA',
  ],
  live: [
    'mara',
    'We go live in thirty. Play both, or keep it here?',
    30.6215,
    3.4432,
    'AAAFNWZXQMSZZZXVRPSVWXXWWVTPLMPQQQNHCELSVVUUUTQLMMKIGECAAAAAAAAABGNTWWVUQKGLRWYXVUTRMIDAAAAAAAAAAADINQPMHCAFMSUTNHINPMIIJLOOOONMKHFEBAAAAAAA',
  ],
  crew: [
    'mara',
    'One mandatory stop. One crew.',
    34.2197,
    2.35,
    'AABGMSWZZXWXYYXVUUUSPOONIFKQUWWVSPKGFEDJQVVVUTRLFBBAAAAAAAAAAAAEJPUVUTTTQLFCFMRSRRQPNKHECAAAAAAA',
  ],
  long: [
    'mara',
    'Then we run long. Or we box on lap one and undercut him.',
    36.7247,
    3.4819,
    'AAAFNVYXXXWWXWVRNLQUWVTSSSRRSUVUUUUUUSQPPOJEAAAAAAACHNSUUQQWYZXRJIPVXYYWSKEDEINRRQPNNORUVURLFBGMQTUTSSRQPOMJHILOQQPPQOKFBDHMOOMKLLKIGEBAAAAAAA',
  ],
  vertex: [
    'mara',
    'That was Vertex. Beat Park and they’ll offer you a drive.',
    40.3616,
    3.6094,
    'AABGOUUTSQNIHMPOKHFIPVXXVRKFJOSTSQMIEBBCCCBBAAAAAAAAAGNUXXUOHDABFKOSVWYXWVPICACCCAAAAABGMQTVXWWWYYXWXYZYXTLEIORPNOQRPOPPMHIOSTTRRRRPNNNLGCBAAAAAAAA',
  ],
  meet: [
    'mara',
    'Meeting’s in five. If you go in, they’ll see you.',
    44.126,
    3.0865,
    'AADKRVXZZZYUTUTTRNIKPRRPKEDKQTUUTTSRPONKGCAAAAAAAAAAAADJPQMINSTSNIMTWWVVTRSTTTTTTSTQLGCAAAAAAFMSUSOJFFFFJRVWVUSRPOMJGECAAAAAAA',
  ],
  offer: [
    'mara',
    'The offer from Vertex is in your bag.',
    47.3675,
    2.6048,
    'AACJRYZZYWWXXXTNGFLPQNHGNSSRROIHNRTTRMFDGMQRQPLFBBCDDDDCAAAAAAAFKOOMJLOQPPPPPQQNJLQRRRQQQPOMLIFDEFEBAAAAAAA',
  ],
  gone: [
    'mara',
    'Vertex stopped calling.',
    50.1273,
    1.872,
    'AAAGNUXYYVOHFIPUWURLGFFEEEEDCBCDDDDDCGOTUTTQKECCCEGKRVXYXWVTSQPOOONLGCAAAAAAA',
  ],
  stayed: [
    'mara',
    'You stayed. That means something.',
    52.1543,
    2.2881,
    'AABGMQTVVSMGEEHQXYXYYYXWUUSOLJGDBAAAAAADHLMLKKNSUUTSPOPRSTUVWWVRLGFIOQOMLIECGKMMLMMMIEBAAAAAAA',
  ],
  order: [
    'mara',
    'Finish behind Nico in the points. Or race him clean.',
    54.5974,
    3.306,
    'AAAABGOUXZZZZVNGCDKSVSMLPUVUUTUUUUUUUTPIFLQRQPPOOOOONNLHDABGLQRQQQQQPMIECDDCCBAAAAAAAEJOQRQNLMQSSSQMGEGLPRPMGDEDEINOONNMLKIHHFDAAAAAAAA',
  ],
  title: [
    'mara',
    'Harbour again. Vertex are waiting. Win the title, you lead this team.',
    58.0584,
    4.295,
    'AAAACHOVXYYWTPQSTTSQNKHHKLLLKJJJJIGDAAAAACFIJKOTVWWSLFFLRUSOIEDDHNQQNKLOOOPQPNLLLKKMMJFAAAAABFKORTVXZZZZXRKEDEJPTTTTRQSTSRRPLHDACHMPQPONPSTTSQMJLQROJECCCDDFJMNNMMLJIHFCAAAAAA',
  ],
  deal: [
    'mara',
    'Harbour again. Nico’s trying to keep you both here.',
    62.5084,
    3.0857,
    'AAAAELSXZZYVSSUWWXWTOKILNNNMMLKKKIFBAAAAAAADIOSVWWRKKSXYXXVQJEDDDEJQUUTSTTSRQOIDDDGMQRNIDGLOOKGJORSUURNHCDILMMLKJHHHHFCAAAAAAA',
  ],
  points: [
    'mara',
    'Harbour again. Whoever’s ahead in the standings gets the seat.',
    65.7491,
    3.4866,
    'AAAACGNUXYYWTQRTTUTSOKHJMMLLLLKKKHEAAAAAAADJPTVXYWSQSVYYVRRUXVROOQTUUSSUVVUTQNHEDCGNRSSRRRRQOOOONMJECBCHMPPPLGDCCDILKHDCEINONMLKIGDBCBAAAAAAAA',
  ],
  choice: [
    'mara',
    'Both cars in the points? Or go for the win?',
    69.3907,
    2.8431,
    'AACIQVYYXUPIDDGHIOUWXXXWTPLPSTTSROJDACHOTVWWWXWSMGDDDDCBAAAAAAAAAEJOSTSQMJKQVYZXUOIDHNQPMPRQNLNQRQQQPOMLKJJHEAAAAAAA',
  ],
  tell: [
    'nico',
    'Tell them why you called, Mara.',
    72.3888,
    2.1413,
    'AAAACEJRWYYYWVSPORTRPOMLLKIFCAAAAAAELSWXXWXYXVSMHEIQWYXXWXWRKKRUUTTTTTTSSTTTSRNIEAAAAAAA',
  ],
  boots: [
    'nico',
    'I brought your old karting boots. Burnt heel and all.',
    74.6851,
    3.0974,
    'AAAGNSUUQLKRWXWSPOOSUUVXXXXXUQJEEGKQUVWWUQKFHMQRRPLLNNNNMKHCAACEEEEDDDBAAAAAAGOUYZZZWTQMHEDHOTUTSRPOPPQRSPPRRRRQPONMLJHDAAAAAA',
  ],
  harbour: [
    'nico',
    'Six years. Still showing me moving over at the last corner.',
    77.9375,
    3.6593,
    'AAAACEEGMQRNIDDEEHOSUVTSTSRQOMKHEDDDCBAAAAAAAAACDCBGNUYYWVSNJIINSTSSRQRTUUTTUWYYXXXWUQOSVVWWXYXVVSMJKNOONKINRRRSSSSRRPMIEBABDHOSSSQPPONMLLKHDAAAAAAAA',
  ],
  softs: [
    'nico',
    'One fresh set of softs. If you want mine, ask me this time.',
    81.7518,
    4.1238,
    'AAAAEIOUYZYXXZXRJEEJOSTQKFEEEEFLRUTPMMMJFEFGIOSTTRNIEBAAAAABDEEEDCBAAAAAAAAACHNPLHNUVUSRUXXVTRNJMRSSQQPONMMMNNMKGCAAAAAEJQVYYXVRKFFINRQPMKLNLHDCBBFJLMMLLLKKJIGDAAAAAAA',
  ],
  thanks: [
    'nico',
    'Thanks for the tyres. I know what they cost you.',
    86.0306,
    2.7199,
    'AADKRVWVSQMIEEDCGJJJMNJEEJMOOONMLKKJIHGFFEDCCCAAAAAAAAAAAAAEKQTVYZYYXWWWVTQKKQSSOIEIORROKFEECBFKMNNMKIGDBAAAAAA',
  ],
  asked: [
    'nico',
    'At least you asked for the tyres.',
    88.9055,
    2.3698,
    'AAABFLQSROMORTUVVWVPIEDCBAABBAAAAAAAACHMQTUWXXYYYYXUOIGECBCBDHKKIIIFDFJMMMLLKJIIHHGEDCCCBAAAAAAAA',
  ],
  promise: [
    'nico',
    'Let them through. We’ll give it back. Then the flag.',
    91.4303,
    3.1641,
    'AACIOTWXVQKFKRUWWTMFEJPSTSSSRQONKHDAAAAAAAAAAAACHLQUUOMSWUPRUTNHDIPTSQPOLHDAAABAAAAAAAAAAAAAAEKSWYXYZZYTMFGMRTSRPONMLJHEBAAAAAAAA',
  ],
  tape: [
    'nico',
    'Who else has the tape?',
    94.7494,
    1.99,
    'AAAFNUXYXWVXXXXYYXVUSOKGEEFFEEDCCBAAAAAAEKPRQNIECHNOKFEIPTTSRQPOLHDAAAAAAAAAAAAAAA',
  ],
  coward: [
    'nico',
    'Six years they called me a coward.',
    96.8944,
    2.842,
    'AAAABCEEFIPUUQLHDEEEFIQVWVUVXYYWTSSRQNKGFFECBAAAAAAAABFIOVYWRKFHIJMTWXWVURNPUYYXWVUSLFDDGLQSSSSRQPPONMMKHDCBAAAAAAAA',
  ],
  mum: [
    'nico',
    'Mum finally watched that race. She says I owe you dinner.',
    99.8914,
    3.5692,
    'AACIPUYZZYXWXYWSLEEKRUVVUUUVVUVUROSWVTOIDDCBAAEKPQOLIFEHLOQQPNMLKIGDCCCCCBAAAAAAAAAAABDFJMMJFHNSTSPLLQUVVVWXYWVTSRRRRSSQMHFLRSQOOONNNMKIGDAAAAAAA',
  ],
  quiet: [
    'nico',
    'You had both channels, and you kept quiet.',
    103.6156,
    2.8487,
    'AAADINRUWXWVWVQKGKSYZZZXSLEBABDGLQRPOOOOOOONNMLJHFDDDDBAAAAAAAADHMQUURQRSRMFEIORSOIDCDDCEGLSVWWUSQPPNLHDBCBBAAAAAAAA',
  ],
  pit: [
    'nico',
    'I’d like first call.',
    106.6193,
    1.702,
    'AACIQWYXWTNLRVWXYYXVUSNHDCDDDCFMRTTSRPLGDDDCBCFGKPSSQONNMLKIIGEAAAAAAAA',
  ],
  jacket: [
    'nico',
    'They promised me a contract. I got a jacket.',
    108.4763,
    3.2225,
    'AACGMSVTNFDGKPUXZZZZXSLGEELRTSQQRROIGJKOSUUTTSPJFEHMOPPPNKGDBBBABCCBBAAAAAAAAELSWVSOKPUURMGHNQOIEFLRUTROKFCBCFJMLJHHEAABBBAAAAAAAAA',
  ],
  agreed: [
    'nico',
    'They say you’ve agreed to stay behind me. Did you?',
    111.8538,
    3.2528,
    'AAAFNTWXWTNHEDGNTVVWWXYXUTWWTNMSVRLHKQUWXXWVSNHCDGLPMHEELSWXWXWRLLRTQMMPSTTUUVXZWQJLOPOOONNMKHDAAAAAAAAAACEFJRWWRMOVYZYWUTRMHCAAAAAAA',
  ],
  truth: [
    'nico',
    'Just tell me before we get out there.',
    115.2616,
    2.496,
    'AAAADKRUSNIECABEHOTWXXWVTRQPPPQPNLIFBAAAAAAFLONJGHOVYYYYXUUXXUOLRVVTQJFKQSSRRQOJFCDIMNNMLLLJHECAAAAAAA',
  ],
  held: [
    'nico',
    'You kept your word. I needed that.',
    117.9126,
    2.6317,
    'AAAFLQSSOIEFGIORQLFBBBCEHNRSRPOMMPSTTSRQPOOOMIECBBAAAAAAAACINPPQSUVWXXYYYYVPMRTSMGFLQTSRPOMKHFCBDDCCBAAAAAAA',
  ],
  where: [
    'nico',
    'I kept looking back. Where were you?',
    120.6993,
    2.6172,
    'AABGMQRQMHFHMTXWPHDHNSWXSKIMSUVWVQRVWWVVTSQOJEBDGGFEECAAAAAAAACIORSSSSRSSTTRQSWYYXYYYYYVSQPOMKJHGHFDBAAAAAA',
  ],
  pass: [
    'nico',
    'That pass... I couldn’t help smiling.',
    123.4715,
    2.71,
    'AABFKPSURLGFEGHIJMPRQPPQQQPNJHHGGFEDBAAAAAAAAAFNVZZYSKHKRXXTVYXUSSTTUWWVQKEEFGGGHNTVVUUUTTTTUUSTTTSQLGCAAAAAAAA',
  ],
  knew: [
    'nico',
    'At least we knew we were racing.',
    126.3365,
    2.62,
    'AACIORQMLOSTVXXXWUQJEEEDBCDDBAAAAAAAAAADGILPSTTUWXXYYYYXUSQOLJJKNPPPNKJMMLJHJNPQQRPNJFDEIMOPQPPOMIEBAAAAAAA',
  ],
  open: [
    'nico',
    'You played my tape. This time, leave both channels open.',
    129.1115,
    3.5242,
    'AABGNTWUOHJPUXYWVQOUYXUTTSNHEFLRUWVTSPLHEBACCBAAAAAAAAAAAAAABHOVWRJFEDDGKPSVXXXWVVUUVXXUOIEKSXYZZWPIECDHNSTSTTTTSQMJPUWWWUNGFIOSTSRPLHDBAAAAAAA',
  ],
  after: [
    'nico',
    'You and me, after this? We listen to that tape together.',
    132.7907,
    3.752,
    'AAAEJOSVXXWVWXYYXXWVVVVVWXYWSMGCAAAAADIPUVUSOJECHOQOQUVVWVSLGFEEEEDBAAAAAAAAAACHNSWYYWUVXXTMIINSTSOIGKMORSRQMHCCEFJORSRRQMGCBDHMPMMSUUSOILOQPNMJFBAAAAAAA',
  ],
  safe: [
    'mara',
    'The car can wait. Call home before they see the replay.',
    136.6977,
    3.7572,
    'AABGNUWRIGHIILRVWVURMGDGMQRQQPOPTWWVTQNKHDBCCBBAAAAAAAADHJNSWXYXYZYVQLIIKNSUVUTTSSRNLQTQKEBFMSUVWXWSPVYWSKFEFIPUUUTOMQSRNLLORRRPNIDDDDINQPONLKKJHDAAAAAAA',
  ],
  garage: [
    'mara',
    'Keep the boots. That’s your garage now.',
    140.6099,
    2.6766,
    'AAAABELTXYWQICDJSWTMINUYZZXUPJEBACEEEDCBAAAAAAADJQUVVURMFBCDGMQQOLIGJNQQRSSTTTTSRPLGDDGKMNNMLLLMMLJIGEBAAAAAAA',
  ],
  data: [
    'mara',
    'Forget the simulator. Now we’ve got real data.',
    143.4415,
    3.0948,
    'AAAADJRVUNJQXYVPHDKRURKFEGNTWXYYXVUTSRSSSRQOOPONLJGECAAAAABFKNPSTUUUUVWYWSTXXUNGCGOUXYXUNHHLPSUUVVVTPKJPUVVVVURRTTROKHEBAAAAAA',
  ],
  quick: [
    'mara',
    'Park left her mic on. She said you were quick.',
    146.6913,
    3.1839,
    'AAACDEGKQUXZZXSKEDHMRWZZUMEACDGLQSTUUUUUURMGFKPQQQPOMLKJIGEAAAAAAAAABDEFIPVWWUPJFFGLSWWWUQLKMOPRRPMLMLIECEGHINTWVURNHDAABBAAAAAAAA',
  ],
  dry: [
    'mara',
    'Let’s get those boots dry first.',
    150.0302,
    2.5,
    'AAAEJNRVYZXRICDFECBGPWZYSKDAELTXYXXUPLJGEEKQVXWSMGDEEDBBFMSWWWVUUUUTOHCAFMTXXXVUSQNIFDEEDCBCCBAAAAAAAA',
  ],
  nerve: [
    'mara',
    'Facing them took nerve. So did that drive.',
    152.6852,
    3.0,
    'AAAFNVXWWVSLHGIQWXYXWUTVWWWXYVOGGNTWUNGBEKQTTTTSRQQPPONJFBAAAAAAABCEEFIQWYYYWSTXXRLMRUTSROKFDEJOQQQPONNNNNOOOMJEBAAAAAAAAA',
  ],
  sessions: [
    'mara',
    'Fast in both sessions. Wish we’d played it.',
    155.8402,
    3.0148,
    'AACJRWXVUVWVTOIFEELTXXYWSPUYYXWSNGCDEFLRVTQLGDEFJMNMMMMMKHEEEDBAAAAAAAAAAABEHKQXZZTLGFEHNSSPKFCDEEKQTTRQPOPPOLHDAAAAAAAAAAA',
  ],
  sector: [
    'mara',
    'Leave the interview. Let’s look at the sector times.',
    159.01,
    3.4281,
    'AAADHKMPUXYXWXXUOJOVXYYXXWWTMJOROKIJMNPPOLJHFEDAAAAAAAAACFJMRVWTMFDEFJNPTXZZVOHGMOKFCFKNKGEEHOUURLECBBGKNNJFEHLNOOONNNNNMLLLKJFDDDCBAAAAAAAA',
  ],
  nailed: [
    'mara',
    'We nailed that stop.',
    162.5931,
    1.8,
    'AABFJLMORTTSSSRRRQQQRTUUVVWXYYWUQMKLSXYYWUPKFDFGGGFEKRVVUTSQNJEBDEDBAAAAAA',
  ],
  review: [
    'mara',
    'We’ll go through it with the crew.',
    164.5481,
    2.34,
    'AAADHLQSUUSOMSWYZYYXVRLFBDHMRVWUTSRSRRQOMIEBAAAAAAEIMOPRUVUPICADJQRMFDEEHMQRSTUTTSROMJGDAAAAAAAA',
  ],
  papers: [
    'mara',
    'Check your phone. They’re sending paperwork.',
    167.0431,
    2.88,
    'AAAABDFJRWXVPHCCIPUVSLFDKTZZYYXWUSPNMLJHGEBAAAAAAAAAAAAFLRSRNHEEFJRWWWWWVUUUUUUQKGMRUVURKFKQSROLMPRQPOLHDBCDCAAAAAAAAA',
  ],
  places: [
    'mara',
    'Three places. The board saw that.',
    170.0781,
    2.73,
    'AAAAAAELRSTVXXVTOIEFIOTXYXWUPJFFHMQQPNMLJGDDCAAAAAAAAAAAAAAAABHOTSNLLQVXYYYXWTOIEEFFIPUVUTTTRNLPRRRPNLKHDBAAAAAA',
  ],
  sit: [
    'mara',
    'Rough one. Come and sit with me.',
    172.9631,
    2.5393,
    'AAADGJKNSVYZZWRLEBACGKMOPPOONNNMKGDAAAAAAAAAAAADEJQVXYXXXXWVVUPJFEGNUWUQKEEJNQPKEEKQTTTTSRPOONMJEBAAAAAA',
  ],
  won: [
    'mara',
    'A win at Harbour. Both channels heard that.',
    175.6574,
    3.39,
    'AAACHNRTTROMMPUWXXXYXXXXVRLHJKIGLRWXXXXWSLJORRPMKHEBAAAAAAAAAAAAAAAAAAAAAAAGOVZZZZVNGBBDFKSWXWWURRTTSPMHEEIOSSTTSPKFGNSTSRRQPNKGCCBAAAAAAA',
  ],
  both: [
    'mara',
    'Two cars in the points. I’m saving that tape.',
    179.2024,
    3.21,
    'AAABDEGNUYYXVRLFEHNSVXXXXWUQKHMRUWWWTMFBEJORRRQPOMKIFDCCDDDBAAAAAAACIOSTTSSQLGFFGKSXYYYXVQRUVVUUUVWVUQLFCCDGMRSSSQOLHEBABAAAAAAAAAA',
  ],
  scales: [
    'mara',
    'Take the long way back. I’ll meet you at the scales.',
    182.5674,
    3.4142,
    'AAAABDHNSTTQKFADJRVTQPRUYZZZYXVUUVWXXXWRKGMTVUTSSRQPMJFBBCBAAAAAAAAAAEJPTUTSSTUVVURMGFJORTTSSUTNGHORPJGFFFDGNSUUTTSSRQPPONMJHFEEEDCAAAAAAAA',
  ],
  champ: [
    'mara',
    'It’s official. You’re world champion.',
    186.1366,
    2.862,
    'AAAFLRUSLFIRWVOGELUYXRKGGLRTSRQNMKHEAAAAAAAAAAAAAAAAAAAAEKPSTTSQOLKNQTVXYYYXVUSNIDCEFJQVVUTTSPJHMPPPPPPONMMLIEBAAAAAA',
  ],
  signed: [
    'mara',
    'Vertex signed. You’re alongside Park. Nico stays here.',
    189.1536,
    3.872,
    'AAAEJPWZZZWOHKSXYUOGDFFFFKSXXVUTSSRRQQPMHDBAAABGMRUVXYXVSSUXYYWUTSSPJEFLSUUTTRNHDEJOSUVVUTPKFCCDCAAAAAAAAABHOTWXYVNGKSWWTOIFEFNTVVUTSNIFFIOSSTTSRQPNKGCAAAAAA',
  ],
  two: [
    'mara',
    'Two signatures. A year each. You owe me a holiday.',
    193.1806,
    3.692,
    'AAACEGNVZYXTNGEIRYZVTWWWVSLFDFKRVWVVVVTOIECBAAAAAAABEHNSSQNKLNQSUUUUTTSSSSRPLIEDEFFEDCBAAAAAAAAAFLRUWWVWXYXVTSTUUUUVUSOLOSUVUTRPQSRNOQRQPOONLIEAAAAAAA',
  ],
  hired: [
    'mara',
    'You got the seat. Nico’s cleared his locker.',
    197.0276,
    3.14,
    'AAAGNTWUOLSXZYVPICHOTRLGFGMUYYWUROKFCCCBAAAAAAAAAAAAAAAAAACIOSUUUUTOHFMSWWWTOIDABDEKSWWWVVUQLMQTSPLJNRUVVUSPLGGLPQPONLJFBAAAAAAA',
  ],
  sim: [
    'mara',
    'Nico keeps the seat. You’re back in the simulator Monday.',
    200.3226,
    3.86,
    'AAADKRVXXXYWQIDJSYZZXSLECEMUXVQJECCCCIQUSMGDGOVYXVSPMHDCBBAAAAAAAAAAAAAAAAAFLQSSQKFJQVXXXVTPJHOUWXWWVRKGFLSWWWWVVVVUUVWWWUSUVVUUUTTSRRQPQRSSRRQPNMKHDAAAAAAAA',
  ],
  wing: [
    'nico',
    'I could read your rear wing all afternoon.',
    204.3376,
    2.942,
    'AAADJSXXTOHDJQVUSSTTUWXYXXYXTOMPVYYXURRVXYXXXWVSQSVWWVUUTTTTSRPNJEAAAAAAFLSVWWVVVUUUVUTRQOJEBAEKQSSSRSSRRQPOOMKHEAAAAAAA',
  ],
  coffee: [
    'nico',
    'Well driven. Coffee’s on me.',
    207.4346,
    2.2308,
    'AAAEIOUXXYYXXVRNKJKOSUVUQMNPONMKJGECAAAAAAAAAABDFKSYYVPJEIOSSPLKOQQQPOOONNNNNMLKIHFDBAAAAAAA',
  ],
  five: [
    'nico',
    'I know that look. Take five.',
    209.8204,
    2.2852,
    'AAADIMPQRSSTVWXYXTRVYZYUOJKNOPRRPMJFDAACCCCBAAAAAAAAAACGNTWWVQIFEDDJQVVUSQPNLKIGEBAAAAAAAAAAAA',
  ],
  mirror: [
    'nico',
    'Right where you said you’d be.',
    212.2606,
    2.3889,
    'AAADILMNNQUWXYYYYXXVRMHDAAAAAEIKKJKOSVWWWWVUSPMMNPPQPPNKGFFGHNTTSRQNJHKNPQPLGDFLPQPONLKIHFCAAAAAAA',
  ],
  race: [
    'nico',
    'That’s how we used to race.',
    214.8045,
    2.2128,
    'AAADIOTUVVVTQKFBAACEFFEDCAAAAAAAACGLRVXXYXWUUWWWVUUVVVSNHDCFLTWWWYYXYXUSOKGEEEEEDDBAAAAAAAA',
  ],
  together: [
    'nico',
    'One more race. Let’s finish it together.',
    217.1722,
    2.6341,
    'AAAFLRYZZYXXWWWWXXXXVUUUTROKGDBCDEDDDCBAAAAAAAAAAAABGLPNIEEDCBCHOUVUTTQLGFJONJDCEJOQNJLQRQOMIGIJIGFDBAAAAAAA',
  ],
  podium: [
    'nico',
    'Get the old boots. They’re coming up on the podium.',
    219.9614,
    3.4817,
    'AAAFMTWUPIDGMQQPOLIIOUYZYYXTOLIFCFLSWXXWTNIDAACEEEEEEECBAAAAAAAAACHOSSOIEGJOUXWUVXXWWXYXVQKEACEECAAAADINQQRSTSOIEIOSVWWVTRTUTSQPOOMKIFCAAAAAAA',
  ],
  speech: [
    'nico',
    'You know, I had a whole speech ready if you lost.',
    223.5981,
    3.3846,
    'AAAFMRVVVXXYZZWTOJEBAAAAAABGNSWXWUTTVYYVVWVQMMRVWWXUOHEEEECCIORRRQMGDEEGLPSSRPNNNMLJHFEDBAAAAAAAEJNMIDDINQRPOOPRSSSQOMKIFDCCCCBBAAAAAAAAAA',
  ],
  lane: [
    'nico',
    'First practice, I’ll wait for you at pit exit.',
    227.1377,
    3.3129,
    'AAAAAADKTZZZWRLHFCDJPTVVURNIDBFKNMJGEEEEEEDBAAAAAADKSWYXWSQUYYWTNHDCCHNRTTTTTTTSRRPMJGDAAAAAEKQTUURLFBDGKPSSQKGHMQQOKFDEEHMNMJGDAAAAAAA',
  ],
  pair: [
    'nico',
    'I told them we came as a pair.',
    230.6056,
    2.5887,
    'AABHPWXWWTMFFFIOTYZZYVQNMKKOQQPPQPNLJHEBAAAAAACEFINRRPKFEFJORSSTTUTSRQOMNOPPNJLONIDEGHKOQRRQPNMKIGDAAAAAAA',
  ],
  gloves: [
    'nico',
    'Check your bag. I left you my Harbour gloves.',
    233.3493,
    2.8202,
    'AAABDFIQXZWOGDIQXYUPOTWVVUTRPPNJECBAAAAAAAAAFMSUVVUUWZZXTMFBDKRVWVWWVTTRPNMOSWXWSMLRUTOIGKPRSSSRPOMIFDEEFEDBAAAAAAA',
  ],
  square: [
    'nico',
    'You beat me fair and square. Keep the boots.',
    236.3245,
    3.0263,
    'AAAEKQVXVSOMQXZZXVQJJNSUTSRPMJGCAAAAAAAABGOVXXXXYYXVUSNIHFEGNUXWVUTSQNLHEBAAAAAAAAADFKSWVOHDHORPLJOTUUSQLFBABDEFEDCBAAAAAAAA',
  ],
  phone: [
    'nico',
    'Three teams have your number. Leave your phone on.',
    239.5058,
    3.0755,
    'AAADJPSVYZYWVSMGFFJRWXXWWWVVUSNIGHJLPUWYXWSNMPSTUUUVUTTTTTROPPNLKIFCAAAAAAAAAAEJOSWXYVQNQUWUOIDGOUXXWVVUTTSRRRQPOMKIGEBAAAAAAA',
  ],
  twice: [
    'nico',
    'Six twelve on Monday. Let it ring twice.',
    242.7363,
    2.9308,
    'AAAABCEEGLSVRKFFGFDDEGMUXYYYYXTOPTUUSSSSSSSRRRSRPOOONNMLJGDAAAAAAAAAAEINQRSRSTSPOPSTTTTTSOIEEHOTVUSQOMJGEEEEEDCAAAAAAAAA',
  ],
}

function scene(s) {
  const { races, bond } = progress(s)
  const last = races.at(-1)
  switch (races.length) {
    case 0:
      return ['early', 'tell', 'seat', 'boots', 'start']
    case 1:
      return ['press', 'harbour', 'sound', 'softs']
    case 2:
      return [last.pick ? 'asked' : 'thanks', 'found', 'promise', 'wet']
    case 3:
      return ['tape', 'split', 'coward', 'live']
    case 4:
      return [last.pick ? 'quiet' : 'mum', 'crew', 'pit', 'long']
    case 5:
      return ['vertex', 'jacket', 'meet']
    case 6:
      return [
        last.pick ? (last.success ? 'offer' : 'gone') : 'stayed',
        'agreed',
        'order',
        'truth',
      ]
    case 7:
      return [
        last.pick
          ? last.success
            ? 'pass'
            : 'knew'
          : last.success
            ? 'held'
            : 'where',
        races[5].pick === 1 && races[5].success
          ? 'title'
          : bond >= 4 && last.pick === 0 && last.success
            ? 'deal'
            : 'points',
        races[3].pick === 0 ? 'open' : 'after',
        'choice',
      ]
    default:
      return []
  }
}

function debrief(s) {
  if (!s.pending || s.rounds.length >= 8) return []
  const r = evaluate(s, s.pending)
  if (!r.pos) return ['safe']
  const replies = [
    ['garage', 'data'],
    [r.mate && r.pos < r.mate ? 'wing' : 'coffee', 'five'],
    ['quick', 'dry'],
    [r.pick ? 'sessions' : 'nerve', 'sector'],
    ['nailed', 'review'],
    [r.pick ? 'papers' : 'places', 'sit'],
    [r.pick ? 'race' : 'mirror', 'together'],
    [r.pos === 1 ? 'won' : 'both', 'scales'],
  ]
  return [replies[s.rounds.length][r.success ? 0 : 1]]
}

function finale(s) {
  const id = ending(s)?.id
  if (!id) return []
  const warm = progress(s).bond > 1
  return {
    champion: ['champ', warm ? 'podium' : 'speech'],
    vertex: ['signed', 'lane'],
    pair: ['pair', 'two'],
    contract: ['hired', warm ? 'gloves' : 'square'],
    reserve: ['sim', warm ? 'phone' : 'twice'],
  }[id]
}

export function lines(s, phase = 'scene') {
  const keys =
    phase === 'scene'
      ? scene(s)
      : phase === 'debrief'
        ? debrief(s)
        : phase === 'ending'
          ? finale(s)
          : []
  return keys.map((key) => {
    const [who, text, start, duration] = clips[key]
    return { who, text, start, duration }
  })
}

// Sampled from the finished speech at 40 Hz. Advance the jaw a fraction
// of a frame so it begins to open as the first vowel reaches the listener.
const shape = new Map(Object.values(clips).map((c) => [c[2], c[4]]))
export function mouthAt(line, secondsIntoLine) {
  if (!line || !(secondsIntoLine >= 0 && secondsIntoLine < line.duration))
    return 0
  const curve = shape.get(line.start)
  if (!curve) return 0
  const t = (secondsIntoLine + 0.016) * 40
  const i = Math.floor(t)
  if (i + 1 >= curve.length) return 0
  const a = curve.charCodeAt(i) - 65,
    b = curve.charCodeAt(i + 1) - 65
  return (a + (b - a) * (t - i)) / 25
}
