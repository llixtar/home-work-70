ВСІ КОМАНДИ ПИШЕМО В POWERSHELL


ДЗ 66.1. Використання курсорів та агрегаційних запитів у MongoDB через сервер Express
1) перевірка даних, вивід виглядає як багато рядків:
curl.exe "http://localhost:3000/items/cursor-ndjson"

2) виберемо лише напої в ціні від 20 до 100
curl.exe "http://localhost:3000/items/cursor-ndjson?category=drink&minPrice=20&maxPrice=100&batch=2"

3) збереження в файл
curl.exe "http://localhost:3000/items/cursor-ndjson" -o items.ndjson
Get-Item .\items.ndjson | Select-Object Name,Length,CreationTime


4) Перша сторінка(keyset-пагінація)
$resp = Invoke-RestMethod "http://localhost:3000/items/cursor-page?limit=2"
$resp | Format-List
$resp.data | Format-Table _id,title,category,price
$after = $resp.nextCursor
$after

5) друга сторінка nextCursor
$resp2 = Invoke-RestMethod "http://localhost:3000/items/cursor-page?limit=2&after=$after"
$resp2.data | Format-Table _id,title,category,price
$after2 = $resp2.nextCursor
$after2

6) третя сторінка(очікуємо один елемент(на момент написання в базі 5 записіів))
$resp3 = Invoke-RestMethod "http://localhost:3000/items/cursor-page?limit=2&after=$after2"
$resp3.data | Format-Table _id,title,category,price
$resp3.nextCursor

7) четверта сторінка(має бути пустою)
$after3 = ($resp3.data | Select-Object -Last 1)._id
$resp4 = Invoke-RestMethod "http://localhost:3000/items/cursor-page?limit=2&after=$after3"
$resp4 | Format-List   # count має бути 0, nextCursor = null
$resp4.data | Format-Table _id,title,category,price


8) пагінація з фільтрами
перша сторінка з фільтрами
$respD = Invoke-RestMethod "http://localhost:3000/items/cursor-page?limit=1&category=drink&minPrice=20&maxPrice=100"
$respD.data | Format-Table _id,title,category,price
$afterD = $respD.nextCursor
$afterD

друга сторінка з тими ж фільтрами
$respD2 = Invoke-RestMethod "http://localhost:3000/items/cursor-page?limit=1&category=drink&minPrice=20&maxPrice=100&after=$afterD"
$respD2.data | Format-Table _id,title,category,price
$respD2.nextCursor


9) Агрегація статистики
curl.exe "http://localhost:3000/items/stats"

10) лише категорія напої
curl.exe "http://localhost:3000/items/stats?category=drink"

11) за діапазоном цін 
curl.exe "http://localhost:3000/items/stats?minPrice=50&maxPrice=60"

12) пошук по тайтлу
curl.exe "http://localhost:3000/items/stats?title=is"




ДЗ 65.1. Розширення функціональності сервера Express з MongoDB Atlas
Додаємо товари англійською роскладкою))


Розширення читання: 

title - частковий пошук 
category - точний збіг
minPric/maxPrice - діапазон ціни
fields - проекція, перелік полів через кому (наприклад: title,price)
limit - кількість документів (до 200)
sort- сортування

всі де category дорівнює drink 
Invoke-RestMethod -Uri "http://localhost:3000/items?category=drink" -Method GET

category дорівнює drink та minPrice = 5 maxPrice = 20
Invoke-RestMethod -Uri "http://localhost:3000/items?category=drink&minPrice=5&maxPrice=20" -Method GET


Створення даних: 

маршрут для додавання одного 
$body = @{ "title"="Coffee"; "price"=149; "category"="drink" } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:3000/items" -Method POST -Body $body -ContentType "application/json"

багатьох документів
$body = @{ items = @( @{ title="Coffee"; price=14; category="drink" }, @{ title="Tea"; price=99; category="drink" }, @{ title="Juice"; price=120; category="drink" } ) } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "http://localhost:3000/items/bulk" -Method POST -Body $body -ContentType "application/json"



Оновлення даних: 

оновлення одного (updateOne)
$body = @{
    price = 999
    category = "drink"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/items/68d98417d4463df53d662777" -Method PATCH -Body $body -ContentType "application/json"

оновлення багатьох документів (updateMany)
$body1 = @{ filter = @{ _id="68d98417d4463df53d662777" }; update = @{ title="Tea"; price=7; category="drink" } } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "http://localhost:3000/items" -Method PATCH -Body $body1 -ContentType "application/json"

$body2 = @{ filter = @{ _id="68e278156bd1c206cd436fe5" }; update = @{ title="Coffee"; price=17; category="drink" } } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "http://localhost:3000/items" -Method PATCH -Body $body2 -ContentType "application/json"

$body3 = @{ filter = @{ _id="68e27ca76bd1c206cd436ffc" }; update = @{ title="Juice"; price=21; category="drink" } } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "http://localhost:3000/items" -Method PATCH -Body $body3 -ContentType "application/json"


заміни одного документа (replaceOne)
$body = @{
    title = "Cake"
    price = 37
    category = "sweet food"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/items/68e27ca76bd1c206cd436ffb" -Method PUT -Body $body -ContentType "application/json"


Видалення даних: 

видаляти один (deleteOne)
Invoke-RestMethod -Uri "http://localhost:3000/items/68e27ca76bd1c206cd436ffb" -Method DELETE


багато документів (deleteMany)
$body = @{
    filter = @{
        _id = @(
            "68d94e9fdf9735cb2a9f4930",
            "68d94eb6df9735cb2a9f4932",
            "68d9882cb6675bdad64c1c66"
        )
    }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:3000/items" -Method DELETE -Body $body -ContentType "application/json"