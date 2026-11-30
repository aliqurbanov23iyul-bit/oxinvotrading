# Lokal OXINVO Control Center

Açılış üçün layihədəki **OXINVO Control Center.lnk** qısayoluna iki dəfə kliklə. İlk normal açılış eyni qısayolu masaüstünə köçürür. İdarəetmə paneli brauzerdə `http://127.0.0.1:3001` ünvanında açılır. Mövcud veb tətbiqi `3000` portundakı öz ünvanında qalır.

Panel Start, Stop və Restart üçün mövcud supervisor-u idarə edir. Pause və Resume əvvəlki lokal skaner kanalından istifadə edir. Backend köhnə proseslə işləyirsə, paneldə bir dəfə **Restart** seç. Stop etdikdən sonra idarəetmə paneli açıq qalır və Start düyməsi backend-i yenidən işə sala bilir.

Qısayol kompüterdə artıq quraşdırılmış, etibarlı imzalı Node.js-ə yönəlir. Lokal panel yalnız `127.0.0.1` ünvanında dinləyir və Cloudflare vasitəsilə yayımlanmır. Paneli idarə edən POST sorğuları lokal mənbə və sessiya açarı tələb edir.
