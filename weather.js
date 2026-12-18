// CrewVault — weather for a sector, from the flight's details on the Roster.
// METAR and TAF from aviationweather.gov (NOAA, free and public), through CrewVault's relay (cached 5 minutes).
// Shows the departure, airports around it, airports along the way, the destination and airports around it,
// each with the weather now and the TAF for about the time the flight is there. For information only.
(() => {
"use strict";
// IATA code, ICAO code, size (L large, M medium, S small) and country, for the airports on the routes map (OurAirports, public domain).
const ICAO_DATA = "AXFZBALMCN;BZXZUBZMCN;HSCZGSGMCN;JGSZSGSMCN;JNHZSJXMCN;DDRZUDRMCN;HQLZWTKMCN;ZFLZWZSSCN;HJBZWHJSCN;JBKZWQTSCN;HETZBHHLCN;ZZHZSZFSCN;ZATZPZTMCN;BFYZSBAMCN;SHCHASRSET;KAAFLKSSZM;MFUFLMFLZM;NLAFLSKLZM;SLIFLSWSZM;HAHFMCHMKM;AJNFMCVMKM;DZAFMCZLYT;DIEFMNAMMG;NOSFMNNLMG;SVBFMNSMMG;FNDVRCFSMV;VXCFQLCMMZ;MNCFQNCMMZ;POLFQPBMMZ;SEZFSIALSC;PRIFSPPMSC;LLWFWKILMW;FKIFZICLCD;IRPFZJHMCD;BUXFZKAMCD;GOMFZNALCD;KNDFZOAMCD;FBMFZQALCD;KWZFZQMMCD;FMIFZRFMCD;ADDHAABLET;AMHHAAMMET;AXUHAAXMET;BJRHABDMET;DSEHADCSET;DEMHADDSET;DBMHADMSET;DIRHADRLET;GMBHAGMMET;GDQHAGNMET;GDEHAGOMET;HUEHAHUSET;JIJHAJJLET;BCOHABCMET;JIMHAJMMET;ABKHAKDMET;AWAHALALET;MQXHAMKMET;MTFHAMTSET;HILHASLSET;SZEHASMSET;ASOHASOMET;TIEHATPSET;BJMHBBALBI;GIDHBBEMBI;KREHBBOSBI;BSAHCMFLSO;HGAHCMHLSO;BBOHCMIMSO;MGQHCMMLSO;BLWHCMNSSO;GLKHCMRSSO;GGRHCGRSSO;JIBHDAMLDJ;DBBHEALLEG;AACHEARLEG;ATZHEATLEG;HBEHEAXLEG;ABSHEBLMEG;CAIHECALEG;CCEHECPMEG;HRGHEGNLEG;LXRHELXLEG;RMFHEMALEG;MUHHEMMLEG;PSDHEPSLEG;HMBHESGLEG;SSHHESHLEG;ASWHESNLEG;SPXHESXLEG;TCPHETBMEG;ASMHHASMER;JUBHJJJLSS;ASVHKAMMKE;EDLHKELLKE;NBOHKJKLKE;KISHKKILKE;LAUHKLUMKE;JJMHKMKSKE;MYDHKMLMKE;MBAHKMOLKE;MREHKMSMKE;NYKHKNLMKE;WILHKNWMKE;WJRHKWJMKE;KGLHRYRLRW;KMEHRZAMRW;DOGHSDNMSD;ELFHSFSMSD;KSLHSKAMSD;EBDHSOBMSD;PZUHSPNLSD;KRTHSSKLSD;MAKHSSMMSS;WUUHSWWMSS;ARKHTARMTZ;BKZHTBUSTZ;DARHTDALTZ;DODHTDOMTZ;MBIHTGWMTZ;TKQHTKASTZ;JROHTKJLTZ;MFAHTMASTZ;MYWHTMTMTZ;MUZHTMUSTZ;MWZHTMWLTZ;SEUHTSNSTZ;SHYHTSYSTZ;TBOHTTBSTZ;TGTHTTGMTZ;ZNZHTZALTZ;RUAHUARMUG;EBBHUENLUG;ULUHUGUMUG;SRTHUSOMUG;FSHWIMISID;DHXWARDMID;KRCWIJISID;RKIWIEBSID;AYJVEAYMIN;AVRVAAMMIN;SDWVOSRMIN;NMIVANMLIN;HGIVEHOMIN;DXNVINDLIN;AHAVEAPMIN;JGBVEJRSIN;JIOWAPMSID;JUHZSJHSCN;DSYVDDSLKH;KTIVDTILKH;BORVLBKMLA;BOJLBBGLBG;VARLBWNLBG;ECNLCENLCY;LCALCLKLCY;PFOLCPHLCY;AXDLGALMGR;JKHLGHIMGR;JIKLGIKSGR;HERLGIRLGR;KZSLGKJSGR;KGSLGKOLGR;AOKLGKPMGR;KSJLGKSSGR;JKLLGKYSGR;LRSLGLESGR;LXSLGLMSGR;JMKLGMKMGR;MJTLGMTMGR;JNXLGNXSGR;PASLGPASGR;JTYLGPLSGR;RHOLGRPLGR;SMILGSMMGR;JTRLGSRLGR;JSHLGSTMGR;TLVLLBGLIL;ETMLLERLIL;HFALLHAMIL;BCMLRBCLRO;BBULRBSLRO;GHVLRBVLRO;CNDLRCKLRO;IASLRIALRO;OTPLROPLRO;SCVLRSVLRO;ESBLTACLTR;AYTLTAILTR;GZTLTAJLTR;KFSLTALMTR;KYALTANLTR;MZHLTAPMTR;VASLTARMTR;ONQLTASMTR;MLXLTATMTR;ASRLTAULTR;TJKLTAWMTR;DNZLTAYMTR;NAVLTAZLTR;BZILTBFMTR;CKZLTBHMTR;ADBLTBJLTR;YEILTBRMTR;DLMLTBSLTR;TEQLTBUMTR;AOELTBYLTR;KZRLTBZMTR;EZSLTCAMTR;OGULTCBMTR;DIYLTCCMTR;ERCLTCDMTR;ERZLTCEMTR;KSYLTCFMTR;TZXLTCGMTR;VANLTCIMTR;BALLTCJMTR;MSRLTCKMTR;NOPLTCMMTR;KCMLTCNMTR;AJILTCOMTR;ADFLTCPMTR;MQMLTCRMTR;GNYLTCSLTR;IGDLTCTMTR;BGGLTCUMTR;NKTLTCVMTR;YKOLTCWMTR;HTYLTDAMTR;COVLTDBLTR;ISELTFCMTR;EDOLTFDLTR;BJVLTFELTR;GZPLTFGMTR;SZFLTFHMTR;SAWLTFJLTR;ISTLTFMLTR;RZVLTFOMTR;RMOLUKKLMD;LZGZULAMCN;MOHWAFOSID;FMTVRQFSMV;NLHZPNLMCN;PHHVNPRLNP;FBDOAFZSAF;HEAOAHRLAF;KBLOAKBLAF;KDHOAKNLAF;KHTOAKSMAF;MZROAMSLAF;BAHOBBILBH;AHBOEABLSA;HOFOEAHLSA;ULHOEAOLSA;ABTOEBAMSA;BHHOEBHMSA;DMMOEDFLSA;DWDOEDMMSA;GIZOEGNMSA;ELQOEGSLSA;URYOEGTMSA;HASOEHLLSA;JEDOEJNLSA;KMCOEKKMSA;MEDOEMALSA;EAMOENGMSA;NUMOENNLSA;AQIOEPALSA;RAHOERFMSA;RUHOERKLSA;RAEOERRMSA;SHWOESHMSA;AJFOESKLSA;TUUOETBLSA;TIFOETFLSA;TUIOETRMSA;WAEOEWDMSA;EJHOEWJMSA;YNBOEYNLSA;ABDOIAALIR;DEFOIADMIR;GCHOIAHMIR;MRXOIAMMIR;AWZOIAWLIR;AEUOIBAMIR;BUZOIBBMIR;KIHOIBKLIR;BDHOIBLMIR;PGUOIBPMIR;KHKOIBQMIR;KSHOICCMIR;KHDOICKMIR;SDGOICSMIR;KKSOIFKMIR;IFNOIFMLIR;RASOIGGMIR;HDMOIHHMIR;IKAOIIELIR;THROIIILIR;PYKOIIPLIR;SNXOIISSIR;BNDOIKBLIR;KEROIKKLIR;BXROIKMMIR;GSMOIKQLIR;RJNOIKRMIR;XBJOIMBLIR;MHDOIMMLIR;BJBOIMNMIR;AFZOIMSMIR;NSHOINNMIR;RZROINRMIR;SRYOINZMIR;LRROISLMIR;LFMOISRMIR;SYZOISSLIR;ADUOITLMIR;PFQOITPSIR;OMHOITRMIR;TBZOITTLIR;AZDOIYYMIR;ZBROIZCMIR;ZAHOIZHLIR;JSKOIZJSIR;AMMOJAILJO;ADJOJAMLJO;AQJOJAQLJO;KWIOKKKLKW;BEYOLBALLB;DQMOODQLOM;AUHOMAALAE;AANOMALLAE;DXBOMDBLAE;ZDYOMDLSAE;DWCOMDWLAE;FJROMFJLAE;RKTOMRKLAE;SHJOMSJLAE;KHSOOKBMOM;MCTOOMSLOM;SLLOOSALOM;OHSOOSHMOM;BHVOPBWMPK;CJLOPCHMPK;DBAOPDBSPK;DEAOPDGMPK;LYPOPFALPK;GWDOPGWLPK;GILOPGTMPK;ISBOPISLPK;KHIOPKCLPK;HDDOPKDSPK;KDDOPKHSPK;LHEOPLALPK;MFGOPMFSPK;MUXOPMTLPK;WNSOPNHMPK;PEWOPPSLPK;UETOPQTLPK;RYKOPRKMPK;KDUOPSDLPK;SKZOPSKMPK;SKTOPSTLPK;TUKOPTULPK;PZHOPZBMPK;BGWORBILIQ;EBLORERLIQ;KIKORKKLIQ;BSRORMMLIQ;NJFORNILIQ;ISUORSJMIQ;ALPOSAPLSY;DAMOSDILSY;KACOSKLMSY;DOHOTHHLQA;ADEOYAALYE;AAYOYGDMYE;RIYOYRNLYE;SAHOYSNLYE;SCTOYSQMYE;GXFOYSYLYE;TAIOYTZMYE;KNHRCBSMTW;LZNRCFGMTW;TTTRCFNMTW;KHHRCKHLTW;CYIRCKUMTW;KYDRCLYMTW;RMQRCMQLTW;MFKRCMTMTW;TNNRCNNLTW;MZGRCQCLTW;TSARCSSLTW;TPERCTPLTW;HUNRCYULTW;RHTZBARSCN;IKIRJDBMJP;TSJRJDTMJP;FUJRJFEMJP;NGSRJFULJP;ASJRJKAMJP;OKERJKBMJP;KKXRJKIMJP;TKNRJKNMJP;MWXRKJBLKR;KWJRKJJMKR;KUVRKJKMKR;RSURKJYMKR;WJURKNWMKR;YNYRKNYLKR;CJURKPCLKR;PUSRKPKLKR;HINRKPSMKR;USNRKPUMKR;ICNRKSILKR;GMPRKSSLKR;KPORKTHMKR;TAERKTNLKR;CJJRKTULKR;OKAROAHLJP;ISGROIGMJP;UEOROKJMJP;MMYROMYMJP;AGJRORASJP;SHIRORSMJP;TRARORTMJP;RNJRORYMJP;OGNROYNMJP;ENIRPENSPH;SFSRPLBLPH;CRKRPLCLPH;BSIRPLESPH;LAORPLILPH;DRPRPLKLPH;MNLRPLLLPH;CYURPLOSPH;CBORPMCMPH;DVORPMDLPH;BXURPMEMPH;DPLRPMGMPH;CGMRPMHMPH;JOLRPMJMPH;TWTRPMNMPH;OZCRPMOMPH;PAGRPMPMPH;GESRPMRLPH;SUGRPMSMPH;CGYRPMYLPH;ZAMRPMZLPH;IAORPNSSPH;TAGRPSPLPH;SWLRPSVSPH;SJIRPUHMPH;WNPRPUNMPH;BSORPUOMPH;TUGRPUTMPH;VRCRPUVMPH;CYZRPUYMPH;TACRPVAMPH;BCDRPVBLPH;CYPRPVCMPH;DGTRPVDMPH;MPHRPVEMPH;CRMRPVFMPH;ILORPVILPH;MBTRPVJMPH;KLORPVKLPH;CEBRPVMLPH;PPSRPVPLPH;RXSRPVRMPH;TBHRPVUMPH;USURPVVMPH;RSIOERSLSA;BKNUTANMTM;TWCZWTSSCN;ALAUAAALKZ;BXHUAAHMKZ;USJUAALSKZ;TDKUAATMKZ;DMBUADDLKZ;BSZUCFMLKG;OSSUCFOLKG;IKGUCFKMKG;CITUAIILKZ;HSAUAITLKZ;DZNUAKDLKZ;KGFUAKKLKZ;BXYUAOLLKZ;KZOUAOOLKZ;SZIUASZSKZ;SCOUATELKZ;GUWUATGLKZ;GYDUBBBLAZ;GNJUBBGLAZ;LLKUBBLSAZ;NAJUBBNLAZ;GBBUBBQMAZ;LHLUBLCMAZ;IKUUCFLLKG;LWNUDSGLAM;EVNUDYZLAM;KXOHUKISUG;KUTUGKOLGE;BUSUGSBLGE;SUIUGSSLGE;TBSUGTBLGE;GDZURKGMRU;KRRURKKLRU;GRVURMGLRU;MCXURMLLRU;MRVURMMLRU;NALURMNMRU;OGZURMOMRU;IGTURMSMRU;STWURMTMRU;AERURSSLRU;ASFURWALRU;ESLURWIMRU;VOGURWWLRU;ASBUTAALTM;KRWUTAKMTM;MYPUTAMMTM;TAZUTATLTM;CRZUTAVLTM;DYUUTDDLTJ;TJUUTDKLTJ;LBDUTDLLTJ;KQTUTDTLTJ;NMAUZFNMUZ;AZNUZFAMUZ;FEGUZFFMUZ;NCUUZNNLUZ;UGCUZNULUZ;NVIUZSAMUZ;BHKUZSBLUZ;KSQUZSKMUZ;SKDUZSSLUZ;TMJUZSTMUZ;TVTUZTPMUZ;TASUZTTLUZ;OMNUZTZMUZ;UZRUASUSKZ;REWVERWMIN;DIUVADUSIN;GDBVAGDMIN;AMDVAAHLIN;IXUVAAUMIN;BOMVABBLIN;BHJVABJMIN;IXGVOBMMIN;BDQVABOLIN;BHOVABPLIN;BHUVABVMIN;HBXVOHBMIN;HSRVAHSLIN;IDRVAIDLIN;JLRVAJBMIN;JLGVAJLSIN;JGAVAJMMIN;IXYVAKEMIN;HJRVEKOMIN;KLHVAKPMIN;IXKVAKSMIN;LTUVALTMIN;NDCVANDMIN;NAGVANPLIN;ISKVAOZLIN;PNQVAPOLIN;PBDVAPRMIN;RPRVERPMIN;SAGVASDLIN;STVVASULIN;UDRVAUDMIN;CMBVCBILLK;BTCVCCBMLK;RMLVCCCLLK;JAFVCCJLLK;KCTVCCKMLK;TRRVCCTMLK;HRIVCRIMLK;BBMVDBGMKH;SAIVDSALKH;KOSVDSVLKH;IXAVEATMIN;IXBVEBDLIN;SHLVEBIMIN;VNSVEBNLIN;BBIVEBSLIN;PABVEBUMIN;CCUVECCLIN;RDPVEDGMIN;DBRVEDHMIN;DGHVEDOSIN;GOPVEGKMIN;GAUVEGTLIN;GAYVEGYMIN;IMFVEIMLIN;JRGVEJHSIN;JRHVEJTMIN;IXSVEKUMIN;AJLVELPMIN;IXIVELRMIN;DIBVEMNMIN;DMUVEMRMIN;PATVEPTMIN;IXRVERCMIN;TEZVETZMIN;UKEVEUKMIN;BZLVGBRMBD;CXBVGCBMBD;CGPVGEGLBD;DACVGHSLBD;JSRVGJRMBD;RJHVGRJMBD;SPDVGSDMBD;ZYLVGSYLBD;HKGVHHHLHK;AGRVIAGMIN;IXDVEABMIN;ATQVIARLIN;AIPVIAXSIN;KUUVIBRMIN;BEKVIBYMIN;IXCVICGLIN;KNUVECXMIN;DEDVIDNMIN;DELVIDPLIN;HDOVIDXSIN;DHMVIGGMIN;GWLVIGRMIN;HSSVIHRLIN;HWRVIHXLIN;JDHVIJOMIN;JAIVIJPLIN;JSAVIJRMIN;IXJVIJUMIN;KQHVIKGMIN;IXLVILHMIN;LKOVILKLIN;MZSVIMBMIN;IXPVIPKMIN;PGHVIPTMIN;SXRVISRLIN;VSVVISVSIN;LPQVLLBLLA;LXGVLLNSLA;ODYVLOSSLA;PKZVLPSLLA;VTEVLVTLLA;XKHVLXKSLA;MFMVMMCLMO;BHRVNBPSNP;BWAVNBWLNP;BDPVNCGSNP;DOPVNDPSNP;SIHVNDTSNP;JUMVNJLSNP;JKRVNJPMNP;JMOVNJSSNP;KTMVNKTLNP;LUAVNLKMNP;KEPVNNGMNP;PKRVNPKMNP;SIFVNSISNP;SKHVNSKSNP;IMKVNSTSNP;TPJVNTJMNP;TMIVNTRSNP;BIRVNVTMNP;AGXVOATMIN;BLRVOBLLIN;VGAVOBZLIN;CJBVOCBLIN;COKVOCILIN;CCJVOCLLIN;CDPVOCPMIN;GOXVOGALIN;GBIVOGBSIN;GOIVOGOLIN;HYDVOHSLIN;CNNVOKNLIN;KJBVOKUMIN;IXMVOMDMIN;IXEVOMLLIN;MAAVOMMLIN;MYQVOMYMIN;IXZVOPBLIN;PNYVOPCMIN;RJAVORYMIN;TCRVOTKSIN;TIRVOTPLIN;TRZVOTRLIN;TRVVOTVLIN;VTZVOVILIN;BUTVQBTSBT;PBHVQPRLBT;YONVQTYSBT;HRFVRAHSMV;HDKVRBKSMV;NMFVRDAMMV;DRVVRMDSMV;GANVRMGLMV;HAQVRMHLMV;KDOVRMKMMV;MLEVRMMLMV;GKKVRMOSMV;KDMVRMTMMV;VAMVRMVMMV;TMFVRNTSMV;RULVRQMSMV;DMKVTBDLTH;TDXVTBOMTH;BKKVTBSLTH;UTPVTBULTH;CNXVTCCLTH;HGNVTCHMTH;LPTVTCLMTH;NNTVTCNMTH;CEIVTCTLTH;PHYVTPBMTH;HHQVTPHMTH;MAQVTPMMTH;THSVTPOMTH;PHSVTPPMTH;URTVTSBMTH;NAWVTSCMTH;CJMVTSEMTH;NSTVTSFMTH;KBVVTSGLTH;USMVTSMLTH;HKTVTSPLTH;UNNVTSRMTH;HDYVTSSLTH;TSTVTSTMTH;UTHVTUDLTH;SNOVTUIMTH;PXRVTUJMTH;KKCVTUKMTH;LOEVTULMTH;BFVVTUOMTH;UBPVTUUMTH;ROIVTUVMTH;KOPVTUWMTH;BMVVVBMMVN;VCLVVCASVN;HPHVVCILVN;CAHVVCMMVN;CXRVVCRLVN;VCSVVCSMVN;VCAVVCTLVN;DINVVDBMVN;VDHVVDHMVN;DLIVVDLMVN;DADVVDNLVN;HANVVNBLVN;HUIVVPBLVN;UIHVVPCMVN;PXUVVPKMVN;PQCVVPQLVN;VKGVVRGMVN;TBBVVTHMVN;SGNVVTSLVN;THDVVTXSVN;VDOVVVDMVN;VIIVVVHMVN;NYUVYBGSMM;BMOVYBMSMM;TVYVYDWMMM;HEHVYHHMMM;KETVYKGMMM;KHMVYKISMM;KYPVYKPMMM;KAWVYKTMMM;LIWVYLKMMM;LSHVYLSMMM;MDLVYMDLMM;MGZVYMEMMM;MYTVYMKMMM;MNUVYMMSMM;MOGVYMSMMM;MWQVYMWSMM;NYTVYNTLMM;BSXVYPNSMM;PBUVYPTMMM;AKYVYSWMMM;SNWVYTDMMM;THLVYTLMMM;RGNVYYYLMM;UPGWAAALID;BMUWADBMID;DPSWADDLID;LOPWADLLID;SWQWADSSID;TMCWATKSID;WGPWATUSID;BWXWADYSID;TTEWAEEMID;TRTWAFBMID;LLOWAFDSID;PLWWAFFMID;TLIWAFLSID;OJUWAFUSID;HMSWAGBSID;KLPWAGFSID;PKYWAGGMID;YIAWAHILID;CXPWAHLMID;KWBWAHUSID;TJSWAGDSID;DTDWALJSID;BPNWALLLID;TRKWAQQMID;AAPWALSMID;GTOWAMGSID;NAHWAMHMID;LKMWAMISID;MDCWAMMLID;UOLWAFYSID;BTWWAOCSID;PKNWAGISID;KBUWAOKSID;TJGWAONMID;BDJWAOOLID;SMQWAGSSID;TBMWAGTSID;NAMWAPNMID;AMQWAPPLID;LNUWAQMSID;BEJWAQTMID;MLGWARAMID;JBBWARESID;JOGWAHHMID;SOCWAHQLID;SUBWARRLID;SRGWAHSLID;ABUWATASID;MOFWATCSID;ENEWATESID;RTGWATGSID;LKAWATLSID;ARDWATMSID;LBJWATOSID;RTIWATRSID;KOEWATTMID;WNIWAWDMID;KSRWAWHSID;KXBWAWPMID;KDIWAWWSID;BTUWBGBMMY;LGLWBGFSMY;KCHWBGGLMY;ODNWBGISMY;LMNWBGJMMY;MKMWBGKMMY;MURWBGMMMY;BKMWBGQSMY;MYYWBGRMMY;SBWWBGSMMY;LWYWBGWSMY;BBNWBGZMMY;LDUWBKDMMY;BKIWBKKLMY;LBUWBKLMMY;TMGWBKMSMY;SDKWBKSMMY;KUDWBKTSMY;TWUWBKWMMY;MZVWBMUMMY;BWNWBSBLBN;PKUWIBBMID;DUMWIBDMID;KJTWICAMID;BDOWICCMID;CJNWICNSID;BTHWIDDLID;TNJWIDNMID;MPCWIPUSID;HLPWIHHLID;CGKWIIILID;TKGWILLMID;LSWWIMASID;GNSWIMBMID;KNOWIMMLID;DTBWIMNSID;FLZWIMSMID;LSRWIMUMID;TJQWIKTSID;NPOWIOGMID;KTGWIOKMID;NTXWIDOMID;PNKWIOOLID;PSUWIOPMID;SQGWIOSMID;DJBWIJJSID;BUUWIJBSID;PGKWIKKMID;BKSWIGGMID;PLMWIPPMID;PDOWIPQMID;PDGWIEELID;MEQWITCMID;LKIWIMLSID;TXEWITKMID;BTJWITTLID;TODWMBTMMY;AORWMKAMMY;KBRWMKCMMY;KUAWMKDMMY;IPHWMKILMY;JHBWMKJLMY;KULWMKKLMY;LGKWMKLLMY;MKZWMKMMMY;TGGWMKNMMY;PENWMKPLMY;PKGWMPASMY;SZBWMSALMY;UAIWPDBMTL;DILWPDLLTL;BCHWPECMTL;OECWPOCLTL;LBWWAQJSID;BXTWALCSID;LPUWAQLSID;XSPWSSLMSG;SINWSSSLSG;CCKYPCCLCC;XCHYPXMMCX;PEKZBAALCN;PKXZBADLCN;CDEZBCDMCN;CIFZBCFMCN;CIHZBCZSCN;BPEZBDHMCN;DSNZBDSLCN;DATZBDTLCN;ERLZBERMCN;YIEZBESMCN;HDGZBHDMCN;HUOZBHZMCN;HLDZBLALCN;LFQZBLFMCN;LLVZBLLMCN;NZHZBMZMCN;BAVZBOWLCN;SZHZBSGMCN;SJWZBSJLCN;TVSZBSNSCN;TSNZBTJLCN;TGOZBTLMCN;UCBZBUCMCN;WUAZBUHMCN;HLHZBULSCN;XILZBXHMCN;WUTZBXZSCN;YCUZBYCLCN;TYNZBYNLCN;RLKZBYZMCN;ZQZZBZJMCN;NZLZBZLMCN;BHYZGBHMCN;AEBZGBSMCN;CGDZGCDMCN;HJJZGCJMCN;HCZZGCZMCN;DYGZGDYLCN;FUOZGFSMCN;CANZGGGLCN;CSXZGHALCN;HCJZGHCMCN;HNYZGHYMCN;HUZZGHZMCN;KWLZGKLLCN;LLFZGLGMCN;MXZZGMXSCN;NNGZGNNLCN;SWAZGOWLCN;ZUHZGSDLCN;WGNZGSYMCN;SZXZGSZLCN;WUZZGWZMCN;DXJZGXXSCN;YLXZGYLMCN;YYAZGYYMCN;LZHZGZHMCN;ZHAZGZJLCN;CGOZHCCLCN;EHUZHECLCN;ENHZHESMCN;WUHZHHHLCN;SHSZHJZMCN;LYAZHLYLCN;NNYZHNYSCN;HQQZHQQSCN;HPGZHSNMCN;WDSZHSYMCN;XFNZHXFMCN;XAIZHXYMCN;YIHZHYCMCN;HAKZJHKLCN;BARZJQHMCN;SYXZJSYLCN;RGOZKHMMKP;FNJZKPYLKP;DSOZKSDMKP;WOSZKWSMKP;AKAZLAKSCN;DNHZLDHLCN;HXDZLDLMCN;GMQZLGLMCN;GOQZLGMMCN;GYUZLGYMCN;HBQZLHBSCN;HTTZLHXMCN;HZGZLHZMCN;INCZLICLCN;JICZLJCMCN;JGNZLJQLCN;LHWZLLLLCN;LNLZLLNMCN;IQNZLQYMCN;THQZLTSMCN;GXHZLXHMCN;XNNZLXNLCN;XIYZLXYLCN;ENYZLYAMCN;UYNZLYLMCN;YUSZLYSMCN;ZHYZLZWMCN;YZYZLZYMCN;AVKZMAHMMN;LTIZMATMMN;BYNZMBHMMN;UGAZMBNMMN;COQZMCDMMN;UBNZMCKLMN;ULZZMDNSMN;DLZZMDZMMN;HVDZMKDMMN;MXWZMMGSMN;MXVZMMNMMN;ULGZMULMMN;BSDZPBSMCN;CWJZPCWMCN;DLUZPDLMCN;DIGZPDQMCN;JHGZPJHLCN;JMJZPJMMCN;LNJZPLCMCN;LJGZPLJLCN;LUMZPMSMCN;KMGZPPPLCN;SYMZPSMSCN;WNHZPWSSCN;XMNZSAMLCN;AQGZSAQMCN;CZXZSCGMCN;KHNZSCNLCN;DOYZSDYMCN;FUGZSFYMCN;FOCZSFZLCN;KOWZSGZSCN;HGHZSHCLCN;HZAZSHZMCN;JDZZSJDMCN;JNGZSJGMCN;JIUZSJJSCN;TNAZSJNLCN;JUZZSJUMCN;LYGZSLGLCN;LCXZSLOMCN;HYNZSLQMCN;LYIZSLYMCN;NGBZSNBLCN;NKGZSNJLCN;NTGZSNTMCN;HFEZSOFLCN;PVGZSPDLCN;TAOZSQDLCN;JJNZSQZLCN;RIZZSRZMCN;HIAZSSHLCN;SQJZSSMMCN;SQDZSSRMCN;SHAZSSSLCN;TXNZSTXLCN;WHAZSWAMCN;WEFZSWFMCN;WEHZSWHMCN;WUXZSWXLCN;WUSZSWYMCN;WNZZSWZLCN;XUZZSXZMCN;YTYZSYAMCN;YICZSYCMCN;YNZZSYNLCN;YNTZSYTLCN;YIWZSYWLCN;HSNZSZSLCN;NGQZUALMCN;AVAZUASMCN;BPXZUBDMCN;BFJZUBJMCN;CKGZUCKLCN;DZHZUDAMCN;DCYZUDCMCN;DAXZUDXSCN;GYSZUGUMCN;KWEZUGYLCN;GZGZUGZSCN;JZHZUJZMCN;KGTZUKDMCN;KJHZUKJMCN;LLBZULBSCN;LXAZULSLCN;LZOZULZMCN;WMTZUMTMCN;MIGZUMYMCN;NAOZUNCSCN;HZHZUNPMCN;LZYZUNZMCN;LPFZUPSMCN;JIQZUQJMCN;RKZZURKLCN;LGZZUSHSCN;TCZZPTCMCN;TFUZUTFLCN;TENZUTRMCN;CTUZUUULCN;CQWZUWLMCN;WSKZUWSSCN;WXNZUWXSCN;XICZUXCMCN;YBPZUYBMCN;ACXZUYIMCN;PZIZUZHMCN;ZYIZUZYMCN;AKUZWAKMCN;ACFZWALSCN;AATZWATMCN;BPLZWBLMCN;IQMZWCMMCN;FYNZWFYMCN;HMIZWHMMCN;SHFZWHZSCN;KCAZWKCSCN;KRLZWKLMCN;KRYZWKMSCN;KJIZWKNMCN;NLTZWNLMCN;RQAZWRQMCN;QSZZWSCMCN;KHGZWSHLCN;TCGZWTCSCN;TLQZWTLMCN;HTNZWTNMCN;URCZWWWLCN;YINZWYNMCN;YTWZWYTSCN;AOGZYASMCN;DBCZYBAMCN;NBSZYBSMCN;CGQZYCCLCN;CNIZYCHSCN;CHGZYCYMCN;DDGZYDDMCN;DQAZYDQSCN;DTUZYDUMCN;HRBZYHBLCN;JNZZYJZMCN;LDSZYLDMCN;MDGZYMDMCN;NDGZYQQLCN;YSQZYSQMCN;DLCZYTLLCN;TNHZYTNMCN;SHEZYTXLCN;YNJZYYJMCN;YKHZYYKMCN";
const $ = id => document.getElementById(id);
const RELAY = "https://roster-relay.sanjay7dudi.workers.dev/wx";
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const two = n => String(n).padStart(2, "0");
const z = t => { const d = new Date(t); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}Z`; };
const zd = t => { const d = new Date(t); return `${d.getUTCDate()} ${d.toLocaleString("en-GB", {month: "short", timeZone: "UTC"})} ${z(t)}`; };
const hm = m => `${m < 0 ? "−" : "+"}${Math.floor(Math.abs(m) / 60)}:${two(Math.round(Math.abs(m)) % 60)}`;

// ---------- Airports ----------
const AP = {}, BY_ICAO = {};
(() => { const M = window.__cvMap; if (!M) return;
  for (const a of M.airports.split(";")){ const m = a.match(/^([A-Z0-9]{3})(-?[\d.]+),(-?[\d.]+)$/); if (m) AP[m[1]] = {iata: m[1], lat: +m[2], lon: +m[3]}; }
  for (const r of ICAO_DATA.split(";")){ const a = AP[r.slice(0, 3)]; if (a){ a.icao = r.slice(3, 7); a.size = r[7]; a.cc = r.slice(8, 10); BY_ICAO[a.icao] = a; } } })();
const R = Math.PI / 180, NM = 3440.065;
const dist = (a, b) => { const p = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2; return 2 * NM * Math.asin(Math.min(1, Math.sqrt(p))); };
const brg = (a, b) => { const y = Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R), x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R); return (Math.atan2(y, x) / R + 360) % 360; };
// Along-track share (0 at departure, 1 at destination) and cross-track distance, on a flat local projection (fine for these distances).
function track(d, a, p){
  const k = Math.cos((d.lat + a.lat) / 2 * R), ax = (a.lon - d.lon) * k, ay = a.lat - d.lat, px = (p.lon - d.lon) * k, py = p.lat - d.lat;
  const L2 = ax * ax + ay * ay || 1e-9, f = (px * ax + py * ay) / L2, cx = Math.abs(px * ay - py * ax) / Math.sqrt(L2);
  return {f, x: cx * 60};
}
const big = a => a.icao && (a.size === "L" || a.size === "M");
// The airports to show: around the departure, along the way, around the destination.
function pick(D, A){
  const all = Object.values(AP).filter(a => a.icao && a !== D && a !== A), total = dist(D, A);
  // Nearest first, large airports a little ahead of medium ones (they more often have a TAF).
  // More are fetched than shown: many smaller airports have no METAR or TAF, and those are left out.
  const near = (c, r, n) => all.filter(a => big(a) && a.cc === c.cc).map(a => ({a, d: dist(c, a)})).filter(o => o.d <= r).sort((x, y) => x.d * (x.a.size === "L" ? 1 : 1.6) - y.d * (y.a.size === "L" ? 1 : 1.6)).slice(0, n);
  const byDist = l => l.sort((x, y) => x.d - y.d);
  const around = byDist(near(D, 160, 6));
  const lim = Math.max(60, Math.min(120, total * 0.12)), route = [];
  if (total > 180){
    const cand = all.filter(a => big(a) && (a.cc === D.cc || a.cc === A.cc)).map(a => ({a, ...track(D, A, a)})).filter(o => o.f > 0.18 && o.f < 0.85 && o.x <= lim);
    const n = total > 900 ? 5 : total > 450 ? 4 : 3;
    for (let i = 0; i < n; i++){ const lo = 0.18 + (0.67 / n) * i, hi = lo + 0.67 / n;
      const b = cand.filter(o => o.f >= lo && o.f < hi).sort((x, y) => (y.a.size === "L") - (x.a.size === "L") || x.x - y.x).slice(0, 2);
      if (b.length) route.push({leg: i, opts: b.map(o => ({a: o.a, f: o.f, x: o.x}))}); }
  }
  const alts = byDist(near(A, 330, 12));
  const used = new Set([D, A, ...route.flatMap(l => l.opts.map(o => o.a))]);
  return {around: around.filter(o => !used.has(o.a)), route, alts: alts.filter(o => !used.has(o.a)), total};
}

// ---------- Reading METAR and TAF ----------
const SM = 1609.34;
function visM(t){ // metres, or null
  if (t === "CAVOK") return 10000; if (/^\d{3,4}$/.test(t)) return t === "9999" ? 10000 : +t;
  let m = t.match(/^(P|M)?(\d+)?(?:\s?(\d)\/(\d))?SM$/); if (m) return Math.round(((+m[2] || 0) + (m[3] ? m[3] / m[4] : 0)) * SM);
  return null;
}
const WX = {MI: "shallow", BC: "patches of", PR: "partial", DR: "drifting", BL: "blowing", SH: "showers of", TS: "thunderstorm", FZ: "freezing",
  DZ: "drizzle", RA: "rain", SN: "snow", SG: "snow grains", GR: "hail", GS: "small hail", UP: "precipitation", BR: "mist", FG: "fog", FU: "smoke",
  VA: "volcanic ash", DU: "dust", SA: "sand", HZ: "haze", PO: "dust whirls", SQ: "squalls", FC: "funnel cloud", SS: "sandstorm", DS: "duststorm"};
const isWx = t => /^(\+|-|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((DZ|RA|SN|SG|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)+)?$/.test(t) && /[A-Z]{2}/.test(t) && t !== "NSW" && !/^(MI|BC|PR|DR|BL|FZ)$/.test(t);
function wxWords(t){
  let s = t, out = []; if (s[0] === "+"){ out.push("heavy"); s = s.slice(1); } else if (s[0] === "-"){ out.push("light"); s = s.slice(1); }
  let vc = false; if (s.startsWith("VC")){ vc = true; s = s.slice(2); }
  for (let i = 0; i < s.length; i += 2) out.push(WX[s.slice(i, i + 2)] || s.slice(i, i + 2));
  let w = out.join(" "); if (s === "TS") w = w.replace("thunderstorm", "thunderstorm"); else w = w.replace(/^(heavy |light )?thunderstorm (.+)$/, "$1thunderstorm with $2");
  return vc ? w + " nearby" : w;
}
// One group of conditions: wind, visibility, weather and cloud, from tokens.
function cond(tokens){
  const c = {};
  for (let i = 0; i < tokens.length; i++){
    let t = tokens[i];
    let m = t.match(/^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/);
    if (m){ const k = m[4] === "MPS" ? 1.944 : 1; c.wind = {dir: m[1] === "VRB" ? "VRB" : +m[1], spd: Math.round(m[2] * k), gst: m[3] ? Math.round(m[3] * k) : 0}; continue; }
    if (/^\d{3}V\d{3}$/.test(t)) continue;
    if (t === "CAVOK"){ c.vis = 10000; c.clouds = []; c.cavok = true; c.wx = []; continue; }
    if (/^\d$/.test(t) && /^\d\/\dSM$/.test(tokens[i + 1] || "")){ t = t + " " + tokens[++i]; }
    const v = visM(t); if (v != null && c.vis == null){ c.vis = v; continue; }
    if (/^R\d{2}/.test(t)) continue;
    m = t.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/);
    if (m){ (c.clouds = c.clouds || []).push({cover: m[1], base: m[2] === "///" ? null : +m[2] * 100, cb: m[3] === "CB" || m[3] === "TCU" ? m[3] : ""}); continue; }
    if (/^(NSC|NCD|SKC|CLR)$/.test(t)){ c.clouds = []; continue; }
    if (t === "NSW"){ c.wx = []; continue; }
    if (isWx(t)){ (c.wx = c.wx || []).push(t); continue; }
    m = t.match(/^(M?\d{2})\/(M?\d{2})?$/); if (m){ const n = s => s ? +s.replace("M", "-") : null; c.temp = n(m[1]); c.dew = n(m[2]); continue; }
    m = t.match(/^Q(\d{4})$/); if (m){ c.qnh = +m[1]; continue; }
    m = t.match(/^A(\d{4})$/); if (m){ c.qnh = Math.round(m[1] / 100 * 33.8639); continue; }
  }
  return c;
}
const merge = (a, b) => { const o = {...a}; for (const k of ["wind", "vis", "clouds", "wx", "cavok"]) if (b[k] !== undefined) o[k] = b[k]; if (b.vis !== undefined && !b.cavok) o.cavok = false; return o; };
function cat(c){ // flight category, from ceiling and visibility (a TAF with visibility but no cloud group counts by visibility)
  const ceil = (c.clouds || []).filter(x => /BKN|OVC|VV/.test(x.cover) && (x.base != null || x.cover === "VV")).reduce((m, x) => Math.min(m, x.base == null ? 0 : x.base), 1e9); // VV/// : sky obscured
  const vis = c.vis == null ? 1e9 : c.vis / SM;
  if (c.vis == null && ceil === 1e9) return "";
  return ceil < 500 || vis < 1 ? "LIFR" : ceil < 1000 || vis < 3 ? "IFR" : ceil <= 3000 || vis <= 5 ? "MVFR" : "VFR";
}
function words(c){
  const p = [];
  if (c.wind) p.push(c.wind.spd === 0 ? "calm" : `${c.wind.dir === "VRB" ? "variable" : two(c.wind.dir).padStart(3, "0") + "°"} ${c.wind.spd} kt${c.wind.gst ? ` gusting ${c.wind.gst}` : ""}`);
  if (c.cavok) p.push("CAVOK"); else if (c.vis != null) p.push(c.vis >= 10000 ? "10 km or more" : c.vis >= 5000 ? `${Math.round(c.vis / 1000)} km` : c.vis >= 1000 ? `${(c.vis / 1000).toFixed(1).replace(/\.0$/, "")} km` : `${c.vis} m`);
  if (c.wx && c.wx.length) p.push(c.wx.map(wxWords).join(", "));
  if (!c.cavok && c.clouds) p.push(c.clouds.length ? c.clouds.map(x => x.cover === "VV" ? (x.base != null ? `sky obscured, vertical visibility ${x.base.toLocaleString("en-US")} ft` : "sky obscured") : `${x.cover}${x.base != null ? " " + x.base.toLocaleString("en-US") + " ft" : ""}${x.cb ? " " + x.cb : ""}`).join(", ") : "no significant cloud");
  return p.join(" · ");
}
function readMetar(raw, ref){ // ref: read the day and hour against this time (an older flight package); now when left out
  const t = raw.replace(/=$/, "").split(" "), i0 = t.findIndex(x => /^\d{6}Z$/.test(x));
  let end = t.findIndex((x, i) => i > i0 && /^(NOSIG|BECMG|TEMPO|RMK)$/.test(x)); if (end < 0) end = t.length;
  const c = cond(t.slice(i0 + 1, end)), m = (t[i0] || "").match(/^(\d{2})(\d{2})(\d{2})Z$/);
  const now = ref ? new Date(ref) : new Date(); let at = null;
  if (m){ at = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), +m[1], +m[2], +m[3]); if (at > +now + 864e5) at = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, +m[1], +m[2], +m[3]); }
  return {...c, at, trend: t.slice(end).filter(x => x !== "RMK").join(" ").split(" RMK")[0]};
}
// A TAF: the base conditions, then FM, BECMG, TEMPO and PROB groups, each with its times.
function readTaf(raw, at0){ // at0: read the day and hour against this time (an older flight package); now when left out
  const t = raw.replace(/=$/, "").split(" ").filter(Boolean), iss = t.findIndex(x => /^\d{6}Z$/.test(x)), vi = t.findIndex(x => /^\d{4}\/\d{4}$/.test(x));
  if (vi < 0) return null;
  const m = (t[iss] || "").match(/^(\d{2})(\d{2})(\d{2})Z$/), now = at0 ? new Date(at0) : new Date();
  let issued = m ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), +m[1], +m[2], +m[3]) : +now;
  if (issued > +now + 864e5) issued = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, +m[1], +m[2], +m[3]);
  const ref = new Date(issued);
  const when = (dd, hh, mi) => { let x = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), +dd, 0, 0) + (+hh) * 36e5 + (+mi || 0) * 6e4; if (x < issued - 5 * 864e5) x = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, +dd) + (+hh) * 36e5 + (+mi || 0) * 6e4; return x; };
  const span = s => { const q = s.match(/^(\d{2})(\d{2})\/(\d{2})(\d{2})$/); return q ? [when(q[1], q[2]), when(q[3], q[4])] : null; };
  const [from, to] = span(t[vi]);
  const groups = [], head = /^(FM\d{6}|BECMG|TEMPO|PROB\d{2}|INTER)$/;
  let cur = {type: "BASE", from, to, tok: []};
  for (let i = vi + 1; i < t.length; i++){
    const x = t[i];
    if (head.test(x)){
      groups.push(cur);
      if (x.startsWith("FM")){ const q = x.match(/^FM(\d{2})(\d{2})(\d{2})$/); cur = {type: "FM", from: when(q[1], q[2], q[3]), to, tok: []}; continue; }
      let type = x, prob = 0;
      if (x.startsWith("PROB")){ prob = +x.slice(4); if (t[i + 1] === "TEMPO" || t[i + 1] === "INTER"){ i++; type = "PROB" + prob + " " + t[i]; } }
      const sp = span(t[i + 1] || ""); if (sp) i++;
      cur = {type, prob, from: sp ? sp[0] : from, to: sp ? sp[1] : to, tok: []}; continue;
    }
    if (/^(TX|TN)/.test(x) || x === "RMK") continue;
    cur.tok.push(x);
  }
  groups.push(cur);
  groups.forEach(g => g.c = cond(g.tok));
  return {issued, from, to, groups};
}
// The forecast for one time: the prevailing conditions, and any TEMPO or PROB groups that cover it.
function at(taf, T){
  if (!taf || T < taf.from || T >= taf.to) return null;
  let c = {}, base = null;
  for (const g of taf.groups){
    if (g.type === "BASE"){ c = g.c; base = g; }
    else if (g.type === "FM" && g.from <= T){ c = g.c; base = g; }
    else if (g.type === "BECMG" && g.from <= T){ c = merge(c, g.c); }
  }
  const temp = taf.groups.filter(g => /TEMPO|PROB|INTER/.test(g.type) && g.from <= T && T < g.to).map(g => ({type: g.type, from: g.from, to: g.to, c: merge(c, g.c)}));
  return {c, temp};
}

// ---------- The sheet ----------
let sheet = null, scrim = null, cur = null;
function build(){
  if (sheet) return;
  scrim = document.createElement("div"); scrim.className = "scrim"; scrim.hidden = true; scrim.addEventListener("click", close);
  sheet = document.createElement("section"); sheet.className = "sheet wx-sheet"; sheet.hidden = true;
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "wx-t");
  sheet.innerHTML = `<div class="sheet-head"><div class="grabber" aria-hidden="true"></div><button type="button" class="pill" id="wx-r">Refresh</button><h2 id="wx-t">Weather</h2><button type="button" class="pill" id="wx-x">Done</button></div><div class="sheet-body" id="wx-body"></div>`;
  document.body.append(scrim, sheet);
  $("wx-x").addEventListener("click", close); $("wx-r").addEventListener("click", () => { load(true); if (cur && cur.satEl) satLoad(true); });
  sheet.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  sheet.addEventListener("toggle", e => { const d = e.target; if (cur && d.dataset && d.dataset.ap) cur.opened[d.open ? "add" : "delete"](d.dataset.ap); }, true);
  sheet.addEventListener("submit", e => { e.preventDefault(); const i = $("wx-add-in"), v = i.value.trim().toUpperCase(); const a = AP[v] || BY_ICAO[v];
    if (!a){ $("wx-add-m").textContent = "That airport isn't in CrewVault's list. Try its 3-letter or 4-letter code."; return; }
    if (!cur.extra.includes(a)) cur.extra.push(a); cur.opened.add(a.icao); i.value = ""; load(false); });
}
function close(){ if (!sheet || sheet.hidden) return; if (cur && cur.satEl && cur.satEl.classList.contains("wx-full")) satFull(false); sheet.classList.remove("on"); scrim.classList.remove("on"); setTimeout(() => { sheet.hidden = true; scrim.hidden = true; }, 420); document.body.style.overflow = ""; }
function open(e){
  const st = String(e.route || "").split(/[–-]/), D = AP[st[0]], A = AP[st[st.length - 1]];
  build();
  if (!D || !A || !D.icao || !A.icao){ cur = null; $("wx-t").textContent = "Weather"; $("wx-body").innerHTML = `<p class="wx-msg">Weather isn't available for ${esc(e.route || "this duty")}: CrewVault doesn't know one of these airports yet.</p>`; }
  else {
    const dep = e.start ? +new Date(e.start) : Date.now(), arr = e.arr ? +new Date(e.arr) : dep + (e.mins || 120) * 6e4;
    cur = {e, D, A, dep, arr, p: pick(D, A), extra: [], data: null, err: "", opened: new Set(), far: Math.floor((dep - Date.now()) / 864e5) >= 2 ? Math.floor((dep - Date.now()) / 864e5) : 0};
    $("wx-t").textContent = `Weather · ${D.iata} → ${A.iata}`;
  }
  scrim.hidden = false; sheet.hidden = false; requestAnimationFrame(() => { scrim.classList.add("on"); sheet.classList.add("on"); });
  document.body.style.overflow = "hidden"; if (cur) load(false);
}
async function load(force){
  if (!cur) return;
  const p = cur.p, list = [cur.D, cur.A, ...cur.extra, ...p.route.flatMap(l => l.opts.map(o => o.a)), ...p.around.map(o => o.a), ...p.alts.map(o => o.a)];
  const ids = [...new Set(list.map(a => a.icao))].slice(0, 30);
  if (!cur.data || force) render(true);
  try {
    const r = await fetch(RELAY + "?ids=" + ids.join(",") + (force ? "&t=" + Date.now() : ""), {cache: force ? "no-store" : "default"});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Weather couldn't be loaded. Try again in a minute.");
    cur.data = {at: j.at || Date.now(), metar: Object.fromEntries((j.metar || []).map(x => [x.id, x.raw])), taf: Object.fromEntries((j.taf || []).map(x => [x.id, x.raw]))}; cur.err = "";
  } catch(err){ cur.err = err.message === "Failed to fetch" ? "No internet connection. Try again when you're online." : err.message; }
  render(false);
}
const chip = k => k ? `<span class="wx-cat wx-${k.toLowerCase()}">${k}</span>` : "";
function fcBlock(taf, T, label){
  if (!taf) return `<div class="wx-fc wx-none"><span class="wx-fl">${esc(label)}</span><span>No TAF for this airport</span></div>`;
  const f = at(taf, T);
  if (!f) return `<div class="wx-fc wx-none"><span class="wx-fl">${esc(label)}</span><span>${T >= taf.to ? `No forecast for this time yet: the current TAF runs to ${zd(taf.to)}.` : `Before this TAF starts (${zd(taf.from)}).`}</span></div>`;
  return `<div class="wx-fc"><span class="wx-fl">${esc(label)}</span><div class="wx-fr">${chip(cat(f.c))}<span>${esc(words(f.c)) || "—"}</span></div>
    ${f.temp.map(t => `<div class="wx-fr wx-tmp"><b>${esc(t.type)} ${z(t.from).slice(0, 5)}–${z(t.to).slice(0, 5)}</b>${chip(cat(t.c))}<span>${esc(words(t.c))}</span></div>`).join("")}</div>`;
}
function card(a, T, sub, opts = {}){
  const d = cur.data, rawM = d && d.metar[a.icao], rawT = d && d.taf[a.icao];
  const M = rawM ? readMetar(rawM) : null, Tf = rawT ? readTaf(rawT) : null;
  if (opts.hideEmpty && d && !rawM) return "";
  const head = `<b>${esc(a.iata)}</b><span>${esc(a.icao)}${sub ? " · " + esc(sub) : ""}</span>`;
  if (opts.hideEmpty && !d) return opts.fold ? `<div class="wx-ap wx-fold wx-ld"><div class="wx-fs"><span class="wx-fh"><b>${esc(a.iata)}</b><small>Loading…</small></span></div></div>` : `<div class="wx-ap wx-ld"><div class="wx-h">${head}</div><p class="wx-msg">Loading…</p></div>`;
  const ageMin = M && M.at ? Math.round((Date.now() - M.at) / 6e4) : null;
  const times = opts.window ? [[T - 2 * 36e5, "−2 h " + z(T - 2 * 36e5)], [T, (opts.tl || "ETA") + " " + z(T)], [T + 2 * 36e5, "+2 h " + z(T + 2 * 36e5)]] : [[T, (opts.tl || "ETA") + " " + z(T)]];
  const body = !d ? `<p class="wx-msg">Loading…</p>` : `
    <div class="wx-now"><span class="wx-fl">Now${M && M.at ? " · " + z(M.at) + (ageMin != null && ageMin >= 0 ? ` (${ageMin < 60 ? ageMin + " min" : Math.round(ageMin / 60) + " h"} ago)` : "") : ""}</span>
      ${M ? `<div class="wx-fr">${chip(cat(M))}<span>${esc(words(M))}${M.temp != null ? ` · ${M.temp}°C / ${M.dew != null ? M.dew + "°C" : "—"}` : ""}${M.qnh ? ` · QNH ${M.qnh}` : ""}</span></div>${M.trend && M.trend !== "NOSIG" ? `<div class="wx-tr">Trend: ${esc(M.trend)}</div>` : ""}` : `<span class="wx-none">No recent METAR</span>`}</div>
    ${times.map(([t, l]) => fcBlock(Tf, t, l)).join("")}
    ${rawM || rawT ? `<details class="wx-raw"><summary>METAR and TAF text</summary>${rawM ? `<pre>${esc(rawM)}</pre>` : ""}${rawT ? `<pre>${esc(rawT)}</pre>${Tf ? `<p class="wx-v">Issued ${zd(Tf.issued)} · valid to ${zd(Tf.to)}</p>` : ""}` : ""}</details>` : ""}`;
  if (opts.fold) // a one-line row with the category now; tap it to open the details
    return `<details class="wx-ap wx-fold" data-ap="${esc(a.icao)}"${cur.opened.has(a.icao) ? " open" : ""}><summary><span class="wx-fh"><b>${esc(a.iata)}</b><small>${esc(a.icao)}${sub ? " · " + esc(sub) : ""}</small></span>${M ? chip(cat(M)) : ""}</summary>${body}</details>`;
  return `<div class="wx-ap"><div class="wx-h">${head}</div>${body}</div>`;
}

// ---------- Satellite pictures (IMD, INSAT-3DR/3DS, public). The phone loads them straight from IMD. ----------
// Each picture is Mercator; the numbers place a latitude and longitude on it (measured from its grid lines).
const SAT = "https://mausam.imd.gov.in/Satellite/";
const SATS = [
  {k: "ir", n: "Infrared", f: "3Dasiasec_ir1.jpg", g: "big", mb: "0.7", note: "Works day and night. The whiter the cloud, the colder and higher its top."},
  {k: "vis", n: "Visible", f: "3Dasiasec_vis.jpg", g: "big", mb: "0.8", note: "Daylight only: dark at night (about 13Z to 01Z over India). Shows fog and low cloud well by day."},
  {k: "wv", n: "Vapour", f: "3Dasiasec_wv.jpg", g: "big", mb: "0.6", note: "Moisture in the middle and upper air: shows troughs and jet streams."},
  {k: "ct", n: "Cloud tops", f: "3Dasiasec_ctbt.jpg", g: "small", mb: "0.4", note: "Colours mark very cold cloud tops, −40 °C and colder: thunderstorm cells."},
  {k: "loop", n: "Loop", f: "Converted/IR1.gif", g: "gif", mb: "10", note: "Infrared over the last few hours, animated. About 10 MB, so best on Wi-Fi."}];
const GEO = {big: {w: 2002, h: 2242, top: 250, bot: 2150, x0: 286, px: 28.575, y0: 1912, k: 1871.5},
  small: {w: 1260, h: 1313, top: 100, bot: 1200, x0: 102.5, px: 18.42, y0: 1021.5, k: 1049.3},
  gif: {w: 1260, h: 1319, top: 100, bot: 1210, x0: 102.5, px: 18.37, y0: 1023.5, k: 1051.9}};
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * R / 2));
const xy = (g, a) => [g.x0 + (a.lon - 50) * g.px, g.y0 - g.k * merc(a.lat)];
const onPic = (g, [x, y]) => x > 0 && x < g.w && y > g.top && y < g.bot;
function gc(a, b, n){ // points along the great circle from a to b
  const toV = p => [Math.cos(p.lat * R) * Math.cos(p.lon * R), Math.cos(p.lat * R) * Math.sin(p.lon * R), Math.sin(p.lat * R)];
  const u = toV(a), v = toV(b), om = Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
  if (om < 1e-6) return [a, b];
  return Array.from({length: n + 1}, (_, i) => { const t = i / n, s1 = Math.sin((1 - t) * om) / Math.sin(om), s2 = Math.sin(t * om) / Math.sin(om);
    const q = [0, 1, 2].map(j => s1 * u[j] + s2 * v[j]); return {lat: Math.atan2(q[2], Math.hypot(q[0], q[1])) / R, lon: Math.atan2(q[1], q[0]) / R}; });
}
const satKind = () => SATS.find(s => s.k !== "loop" && s.k === localStorage.getItem("cv-wx-satk")) || SATS[0]; // the 10 MB loop is never loaded by itself
function satEl(){
  const c = cur;
  if (c.satEl) return c.satEl;
  const el = document.createElement("div"); el.className = "wx-sat"; c.satEl = el; c.sk = satKind(); c.zoom = 0;
  const start = () => { localStorage.setItem("cv-wx-sat", "1"); satShow(); };
  if (localStorage.getItem("cv-wx-sat") === "1") satShow();
  else { el.innerHTML = `<button type="button" class="wx-sgo"><b>Show satellite picture</b><span>INSAT from IMD, with your route drawn on it · about 0.7 MB</span></button>`; el.querySelector("button").onclick = start; }
  return el;
}
function satShow(){
  const c = cur, el = c.satEl;
  el.innerHTML = `<div class="wx-seg" role="group" aria-label="Satellite picture">${SATS.map(s => `<button type="button" data-k="${s.k}" aria-pressed="${s === c.sk}">${s.n}</button>`).join("")}</div>
    <div class="wx-swrap"><div class="wx-sv"><div class="wx-sin"><img alt="" draggable="false"><svg aria-hidden="true"></svg></div></div><p class="wx-sld">Loading the picture…</p>
      <div class="wx-sbar"><button type="button" data-z="-" aria-label="Zoom out">−</button><button type="button" data-z="+" aria-label="Zoom in">+</button><button type="button" data-z="r">Route</button><button type="button" data-z="a">Map</button><button type="button" data-z="f" class="wx-sfs">Full</button></div></div>
    <p class="wx-note wx-snote"></p>`;
  const v = el.querySelector(".wx-sv"), img = el.querySelector("img");
  el.querySelector(".wx-seg").onclick = e => { const b = e.target.closest("button"); if (!b) return; c.sk = SATS.find(s => s.k === b.dataset.k); if (c.sk.k !== "loop") localStorage.setItem("cv-wx-satk", c.sk.k); c.zoom = 0; satLoad(); };
  el.querySelector(".wx-sbar").onclick = e => { const b = e.target.closest("button"); if (!b) return; const z = b.dataset.z;
    if (z === "+" || z === "-") satZoom(c.zoom * (z === "+" ? 1.6 : 1 / 1.6));
    else if (z === "r") satFit(); else if (z === "a") satZoom(1, 0, 0);
    else satFull(!el.classList.contains("wx-full")); };
  v.addEventListener("dblclick", e => { const r = v.getBoundingClientRect(); satZoom(c.zoom * 2, e.clientX - r.left, e.clientY - r.top); });
  let pinch = null; // two-finger zoom
  v.addEventListener("touchstart", e => { if (e.touches.length === 2){ const [a, b] = e.touches, r = v.getBoundingClientRect(); pinch = {d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: c.zoom, x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top}; } }, {passive: true});
  v.addEventListener("touchmove", e => { if (pinch && e.touches.length === 2){ e.preventDefault(); const [a, b] = e.touches; satZoom(pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, pinch.x, pinch.y); } }, {passive: false});
  v.addEventListener("touchend", () => { pinch = null; });
  img.onload = () => { el.querySelector(".wx-sld").hidden = true; img.parentNode.hidden = false; requestAnimationFrame(() => { c.zoom = 1; satZoom(1, 0, 0); }); };
  img.onerror = () => { const l = el.querySelector(".wx-sld"); l.hidden = false; l.innerHTML = `IMD's picture couldn't be loaded. Try Refresh, or open it on <a href="${SAT + c.sk.f}" target="_blank" rel="noopener">IMD's site</a>.`; };
  satLoad();
}
function satFull(on){ // full screen: the picture moves onto the page itself, then back into the sheet
  const c = cur, el = c && c.satEl; if (!el) return;
  el.classList.toggle("wx-full", on); el.querySelector(".wx-sfs").textContent = on ? "Done" : "Full";
  if (on) document.body.append(el); else { const slot = $("wx-sat-slot"); if (slot) slot.append(el); else el.remove(); }
  requestAnimationFrame(() => { satBox(); satZoom(c.zoom > 1 ? c.zoom : 1, 0, 0); });
}
function satLoad(force){
  const c = cur, el = c.satEl; if (!el || !el.querySelector("img")) return;
  el.querySelectorAll(".wx-seg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === c.sk.k));
  const img = el.querySelector("img"), l = el.querySelector(".wx-sld");
  img.parentNode.hidden = true; l.hidden = false; l.textContent = c.sk.k === "loop" ? "Loading the animation (about 10 MB)…" : "Loading the picture…";
  const g = GEO[c.sk.g], pts = [c.D, c.A].map(a => xy(g, a)), out = !pts.every(p => onPic(g, p));
  el.querySelector(".wx-snote").textContent = `${c.sk.note}${out ? " Your route is outside this picture." : " Your route is drawn in yellow."} From IMD (mausam.imd.gov.in); the picture's time is printed on it, in GMT.`;
  img.src = SAT + c.sk.f + "?t=" + Math.floor(Date.now() / (force ? 1 : 6e5));
}
function satDraw(){
  const c = cur, el = c.satEl, g = GEO[c.sk.g], svg = el.querySelector("svg"), inner = el.querySelector(".wx-sin");
  const u = g.w / inner.clientWidth; // image pixels per screen pixel
  svg.setAttribute("viewBox", `0 0 ${g.w} ${g.h}`);
  const ok = p => onPic(g, p), D = xy(g, c.D), A = xy(g, c.A);
  if (!ok(D) && !ok(A)){ svg.innerHTML = ""; return; }
  const line = gc(c.D, c.A, 24).map(p => xy(g, p)).map(p => p.map(n => n.toFixed(1)).join(",")).join(" ");
  const others = [...c.p.route.flatMap(l => l.opts.slice(0, 1).map(o => o.a)), ...c.p.alts.slice(0, 6).map(o => o.a), ...c.extra];
  const dot = (a, big) => { const p = xy(g, a); if (!ok(p)) return ""; const r = (big ? 5 : 3.5) * u, f = (big ? 13 : 11) * u;
    return `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${big ? "#ffd60a" : "#fff"}" stroke="#000" stroke-width="${1.2 * u}"/>` + (!big && c.zoom < 2.2 ? "" : `<text x="${p[0] + r + 2 * u}" y="${p[1] + f * .35}" font-size="${f}" font-weight="700" fill="${big ? "#ffd60a" : "#fff"}" stroke="#000" stroke-width="${2.6 * u}" paint-order="stroke" font-family="-apple-system,system-ui,sans-serif">${esc(a.iata)}</text>`); };
  svg.innerHTML = `<polyline points="${line}" fill="none" stroke="#000" stroke-width="${4.5 * u}" stroke-linecap="round" opacity=".55"/><polyline points="${line}" fill="none" stroke="#ffd60a" stroke-width="${2.5 * u}" stroke-linecap="round"/>`
    + [...new Set(others)].filter(a => a !== c.D && a !== c.A).map(a => dot(a, false)).join("") + dot(c.D, true) + dot(c.A, true);
}
function satBox(){ // the picture box has the picture's shape, so the whole map fits at zoom 1 (full screen fills the screen instead)
  const c = cur, el = c.satEl, g = GEO[c.sk.g], v = el.querySelector(".wx-sv"), inner = el.querySelector(".wx-sin");
  v.style.aspectRatio = el.classList.contains("wx-full") ? "" : `${g.w} / ${g.h}`; inner.style.aspectRatio = `${g.w} / ${g.h}`;
  return {v, inner, g, W: v.clientWidth, H: v.clientHeight};
}
function satZoom(z, ox, oy){ // with a point (pinch, double-tap) that point stays under the finger; with none (the buttons) the focus moves to the middle
  const c = cur, {v, inner, g, W, H} = satBox();
  if (!W) return;
  z = Math.max(1, Math.min(8, z || 1));
  const oldW = parseFloat(inner.style.width) || W, keep = ox != null;
  if (!keep){
    if (c.zoom <= 1.01){ const k = oldW / g.w, P = [xy(g, c.D), xy(g, c.A)]; ox = (P[0][0] + P[1][0]) / 2 * k - v.scrollLeft; oy = (P[0][1] + P[1][1]) / 2 * k - v.scrollTop; } // from the whole map, zoom in on the route
    else { ox = W / 2; oy = H / 2; }
  }
  const fx = (v.scrollLeft + ox) / oldW, fy = (v.scrollTop + oy) / (oldW * g.h / g.w);
  c.zoom = z; const nw = W * z; inner.style.width = nw + "px";
  v.scrollLeft = fx * nw - (keep ? ox : W / 2); v.scrollTop = fy * nw * g.h / g.w - (keep ? oy : H / 2);
  satDraw();
}
function satFit(){ // zoom to the departure, the destination and the airports drawn, with a margin
  const c = cur, {v, inner, g, W, H} = satBox();
  if (!W) return;
  const pts = [c.D, c.A, ...c.p.alts.slice(0, 6).map(o => o.a)].map(a => xy(g, a)).filter(p => onPic(g, p));
  if (pts.length < 2){ satZoom(1); return; }
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), pad = 40;
  const bw = Math.max(...xs) - Math.min(...xs) + 1, bh = Math.max(...ys) - Math.min(...ys) + 1;
  const s = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh), z = Math.max(1, Math.min(8, s * g.w / W));
  c.zoom = z; inner.style.width = (W * z) + "px"; const k = W * z / g.w;
  v.scrollLeft = (Math.min(...xs) + Math.max(...xs)) / 2 * k - W / 2; v.scrollTop = (Math.min(...ys) + Math.max(...ys)) / 2 * k - H / 2; satDraw();
}
const cap = (cards, n) => cards.filter(Boolean).slice(0, n).join(""); // the first n airports that have weather
function render(loading){
  const c = cur, p = c.p, b = $("wx-body"), d = c.data, blockMin = (c.arr - c.dep) / 6e4;
  const sec = (title, note, html) => html.trim() ? `<h3 class="wx-sec">${esc(title)}</h3>${note ? `<p class="wx-note">${esc(note)}</p>` : ""}${html}` : "";
  const missing = d && [c.D, c.A].filter(a => !d.metar[a.icao] && !d.taf[a.icao]);
  b.innerHTML = `<div class="wx-top"><div><b>${esc(c.e.name || "")} ${esc(c.D.iata)} → ${esc(c.A.iata)}</b><span>Departure ${zd(c.dep)} · landing ${zd(c.arr)} · ${Math.round(p.total)} NM</span></div></div>
    ${c.err ? `<p class="wx-err">${esc(c.err)}</p>` : ""}${loading && d ? `<p class="wx-msg">Refreshing…</p>` : ""}
    <h3 class="wx-sec">Satellite</h3><div id="wx-sat-slot"></div>
    ${c.far ? `<p class="wx-note wx-far">This flight is ${c.far} days away. TAFs only cover the next 24 to 30 hours, so for now you see today's weather; the forecast for your times appears closer to the day.</p>` : ""}
    ${sec("Departure", "", card(c.D, c.dep, "", {window: true, tl: "ETD"}))}
    ${sec("Destination", "", card(c.A, c.arr, "", {window: true, tl: "ETA"}))}
    ${sec("Alternates", `Around ${c.A.iata}, at about the time you'd reach them after a missed approach. Tap one to see its weather.`, cap(p.alts.map(o => { const T = c.arr + Math.round(o.d / 4) * 6e4; return card(o.a, T, `${Math.round(o.d)} NM · ${Math.round(brg(c.A, o.a))}° · reach ${z(T)}`, {hideEmpty: true, tl: "At", fold: true}); }), 6))}
    ${sec("En route", "Airports near the track, at about the time you pass them.", p.route.map(l => cap(l.opts.map(o => { const T = c.dep + Math.round(blockMin * o.f) * 6e4; return card(o.a, T, `${Math.round(o.x)} NM off track · ${hm(blockMin * o.f)} after departure`, {hideEmpty: true, tl: "Pass", fold: true}); }), 1)).join(""))}
    ${sec("Around " + c.D.iata, "If you need to return or divert soon after take-off.", cap(p.around.map(o => card(o.a, c.dep + Math.round(o.d / 4) * 6e4, `${Math.round(o.d)} NM · ${Math.round(brg(c.D, o.a))}°`, {hideEmpty: true, tl: "At", fold: true})), 3))}
    ${sec("Added", "", c.extra.map(a => card(a, c.arr, `${Math.round(dist(c.A, a))} NM from ${c.A.iata}`, {tl: "At ETA", fold: true})).join(""))}
    <form class="wx-add"><label for="wx-add-in">Add an airport</label><div><input id="wx-add-in" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. GAY or VEGY"><button type="submit" class="btn-tinted">Add</button></div><p class="wx-note" id="wx-add-m"></p></form>
    <p class="wx-foot">For information only: check your airline's briefing before flight. METAR and TAF from aviationweather.gov (NOAA)${d ? `, fetched ${z(d.at)}` : ""}. Satellite pictures from IMD (India Meteorological Department). Times are UTC. Categories: VFR, MVFR (cloud base 1,000–3,000 ft or visibility 3–5 miles), IFR (base 500–999 ft or visibility 1–3 miles), LIFR (base below 500 ft or visibility under 1 mile).</p>`;
  $("wx-sat-slot").append(satEl());
}
window.__cvWx = {open, pick, readMetar, readTaf, at, cat, words, AP};
})();
