"""Offline learner paths for the reconstructed early-course content."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BASE", "http://127.0.0.1:5182/")
PROOF = Path(os.environ["PROOF"]) if "PROOF" in os.environ else None
expect.set_options(timeout=12000)


def shot(page, name, target=None):
    if PROOF:
        PROOF.mkdir(parents=True, exist_ok=True)
        if target:
            target.evaluate("el => el.scrollIntoView({block:'start'})")
        page.screenshot(path=str(PROOF / f"{name}.png"), animations="disabled")


def open_lesson(page, era, lesson_id):
    tabs = page.get_by_role("navigation", name="Разделы")
    tabs.get_by_role("button", name="Эпохи", exact=True).click()
    label = "Русь удельная" if era == "udel" else "Древняя Русь"
    page.locator(".pc.wide").filter(has_text=label).first.click()
    page.wait_for_url(f"**/#/period/{era}")
    page.locator(".toggle-lessons").click()
    page.locator(f'a[href="#/lesson/{lesson_id}"]').first.click()
    page.wait_for_url(f"**/#/lesson/{lesson_id}")


def section(page, total, index):
    toc = page.locator("details.toc")
    toc.locator("summary").click()
    links = toc.locator(".toc-item")
    expect(links).to_have_count(total)
    links.nth(index).click()
    region = page.locator(f"#sec-{index}")
    expect(region.locator("h2")).to_be_in_viewport(ratio=0.80)
    return region


def open_source(page, region, source, href):
    region.locator(f'.text a[data-ref="{source}"]').first.click()
    page.get_by_role("dialog").get_by_role("button", name="Подробнее", exact=True).click()
    page.wait_for_url(f"**/#/entity/{source}")
    expect(page.locator(f'a[href="{href}"]')).to_be_attached()


def pskov(page):
    open_lesson(page, "udel", "l-udel-novgorod")
    region = section(page, 3, 2)
    expect(region.locator("h2")).to_contain_text("Псков: вече, князь и городское право")
    expect(region.locator('a[data-ref="e-prisoedinenie-novgoroda-1478"]')).to_be_attached()
    expect(region.locator('a[data-ref="e-prisoedinenie-pskova-1510"]')).to_be_attached()
    doc = region.locator("article.doc")
    expect(doc).to_contain_text("кто и где судит")
    doc.get_by_role("button", name="Слепой ВсОШ").click()
    doc.get_by_role("button", name="Законодательство", exact=False).click()
    expect(doc.locator(".fb.ok")).to_contain_text("Верно:")
    doc.get_by_role("button", name="Открыть разбор", exact=False).click()
    expect(doc.locator("mark")).to_have_count(3)
    doc.get_by_role("button", name="Показать ответ", exact=True).first.click()
    expect(doc).to_contain_text("статья 2 отделяет церковный суд")
    shot(page, "pskov-evidence", doc)
    open_source(page, region, "s-pskovskaya-sudnaya-gramota-1397", "https://nnov.hse.ru/ba/law/igpr/psg")
    page.get_by_role("button", name="К уроку", exact=False).click()
    page.wait_for_url("**/#/lesson/l-udel-novgorod")
    expect(region).to_be_in_viewport()


def saray(page):
    open_lesson(page, "udel", "l-udel-orda")
    region = section(page, 4, 2)
    expect(region.locator("h2")).to_contain_text("Сарай: город, торговля")
    compare = region.locator(".cmp")
    expect(compare).to_contain_text("Данные раскопок")
    compare.get_by_role("button", name="Сравнить и открыть разбор").click()
    expect(compare).to_contain_text("точный размер города")
    shot(page, "saray-evidence", compare)
    open_source(page, region, "c-selitrennoe-ceramics",
                "https://shm.ru/archeology/povolzhskaya-arkheologicheskaya-ekspeditsiya/")
    page.get_by_role("button", name="Открыть в галерее").click()
    page.wait_for_url("**/#/gallery?open=c-selitrennoe-ceramics")
    viewer = page.get_by_role("dialog", name="Керамика Селитренного городища", exact=True)
    expect(viewer).to_be_visible()
    img = viewer.locator("img").first
    uri = img.evaluate("async image => (await image.decode(), image.currentSrc)")
    assert uri.startswith(BASE), uri
    credit = viewer.locator(".credit")
    for term in ("Лапоть", "2012", "CC0 1.0", "XIV"):
        expect(credit).to_contain_text(term)
    shot(page, "saray-photo")
    page.go_back()
    page.wait_for_url("**/#/entity/c-selitrennoe-ceramics")
    page.get_by_role("button", name="К уроку", exact=False).click()
    page.wait_for_url("**/#/lesson/l-udel-orda")
    expect(region).to_be_in_viewport()
    open_source(page, region, "s-ibn-battuta-zolotaya-orda-1334",
                "https://www.vostlit.info/Texts/rus5/Battuta_2/text1.phtml?id=12573")
    expect(page.locator("main blockquote")).to_contain_text("После возвращения из Константинополя")


def siberia(page):
    open_lesson(page, "udel", "l-udel-orda")
    region = section(page, 4, 3)
    expect(region.locator("h2")).to_contain_text("Чинги-Тура и Искер")
    table = region.get_by_role("table")
    expect(table.get_by_role("columnheader")).to_have_count(2)
    expect(table.get_by_role("row").nth(1)).to_contain_text("На Туре")
    expect(table.get_by_role("row").nth(2)).to_contain_text("На Иртыше")
    expect(region.locator('a[data-ref="e-osnovanie-tyumeni-1586"]')).to_be_attached()
    shot(page, "siberia-cities", table)
    open_source(page, region, "t-isker",
                "https://archiv.72to.ru/index.php/component/content/article?id=627")
    page.get_by_role("button", name="К уроку", exact=False).click()
    page.wait_for_url("**/#/lesson/l-udel-orda")
    expect(region).to_be_in_viewport()

def krevo(page):
    open_lesson(page, "udel", "l-udel-litva")
    region = section(page, 2, 1)
    expect(region.locator('a[data-ref="e-lyublinskaya-uniya-1569"]')).to_be_attached()
    doc = region.locator("article.doc")
    doc.get_by_role("button", name="Слепой ВсОШ").click()
    doc.get_by_role("button", name="Актовый источник", exact=False).click()
    expect(doc.locator(".fb.ok")).to_contain_text("Верно:")
    doc.get_by_role("button", name="Открыть разбор", exact=False).click()
    expect(doc.locator("mark")).to_have_count(3)
    doc.get_by_role("button", name="Показать ответ", exact=True).first.click()
    expect(doc).to_contain_text("формулирует обещание")
    shot(page, "krevo-evidence", doc)
    open_source(page, region, "s-akt-krevskoy-uniyi-1385", "https://aibkkk.pl/dokumenty-pergaminowe/")
    expect(page.locator("main blockquote")).to_contain_text("applicare")
    page.get_by_role("button", name="К уроку", exact=False).click()
    page.wait_for_url("**/#/lesson/l-udel-litva")
    expect(region).to_be_in_viewport()
    open_source(page, region, "e-krevskaya-uniya", "https://aibkkk.pl/dokumenty-pergaminowe/")
    credit = page.locator("main .credit")
    expect(credit).to_contain_text("D. perg. 188")
    shot(page, "krevo-seal", credit)


def danylo(page):
    open_lesson(page, "udel", "l-udel-galich-volyn")
    region = section(page, 2, 1)
    compare = region.locator(".cmp")
    expect(compare).to_contain_text("Письмо христианам Руси")
    expect(compare).to_contain_text("Рассказ о принятии венца")
    compare.get_by_role("button", name="Сравнить и открыть разбор").click()
    expect(compare).to_contain_text("не подтверждает прибытие войска")
    expect(compare).to_contain_text("не доказывает всеобщей смены обряда")
    shot(page, "danylo-evidence", compare)
    for id, href in (
        ("s-innokentiy-iv-poslanie-k-rusi-1246", "https://journals.tsu.ru/uploads/import/1356/files/4%2842%29_012.pdf#page=14"),
        ("s-galitsko-volynskaya-koronatsiya-daniila-1253", "https://litopys.org.ua/oldukr/galvollet.htm"),
    ):
        open_source(page, region, id, href)
        expect(page.locator("main blockquote")).to_contain_text("Авторский пересказ")
        page.get_by_role("button", name="К уроку", exact=False).click()
        page.wait_for_url("**/#/lesson/l-udel-galich-volyn")
        expect(region).to_be_in_viewport()
    open_source(page, region, "e-koronatsiya-daniila-galitskogo", "https://litopys.org.ua/oldukr/galvollet.htm")
    credit = page.locator("main .credit")
    expect(credit).to_contain_text("не сцена коронации")
    shot(page, "danylo-miniature", credit)

def architecture(page):
    open_lesson(page, "ancient", "l-ancient-tserkov-kultura")
    region = section(page, 4, 2)
    expect(region.locator(".text").filter(has_text="Фотография и возраст")).to_contain_text("защитный павильон")
    check = region.locator(".check").filter(has_text="современный фасад Софии Полоцкой")
    check.get_by_role("button", name="Видимый фасад может относиться к перестройке", exact=False).click()
    check.get_by_role("button", name="Проверить", exact=True).click()
    expect(check).to_contain_text("Музейная атрибуция различает")
    shot(page, "architecture-evidence", check)
    open_source(page, region, "c-sofia-kiyevskaya", "https://sofiia-kyivska.ua/unesco/")
    expect(page.locator("main .credit")).to_contain_text("Роман Бречко")
    expect(page.locator("main .credit")).to_contain_text("Мозаики XI века")
    image = page.locator("main .hero-img")
    uri = image.evaluate("async image => (await image.decode(), image.currentSrc)")
    assert uri.startswith(BASE), uri
    shot(page, "sofia-credit", page.locator("main .hero-fig"))


def pravda(page):
    open_lesson(page, "ancient", "l-ancient-obshchestvo")
    region = section(page, 4, 1)
    table = region.get_by_role("table")
    row = table.get_by_role("row").filter(has=page.get_by_role("cell", name="Закуп", exact=True))
    expect(row).not_to_contain_text("5 гривен")
    row = table.get_by_role("row").filter(has=page.get_by_role("cell", name="Рядович", exact=True))
    expect(row).to_contain_text("5 гривен")
    doc = region.locator("article.doc")
    doc.get_by_role("button", name="Слепой ВсОШ").click()
    doc.get_by_role("button", name="Законодательство", exact=False).click()
    expect(doc.locator(".fb.ok")).to_contain_text("Верно:")
    doc.get_by_role("button", name="Открыть разбор", exact=False).click()
    expect(doc.locator("mark")).to_have_count(3)
    doc.get_by_role("button", name="Показать ответ", exact=True).first.click()
    expect(doc).to_contain_text("Статья 14 называет рядовича")
    shot(page, "pravda-evidence", doc)
    open_source(page, region, "s-russkaya-pravda-zakup-i-ryadovich", "https://nnov.hse.ru/ba/law/igpr/ruspravda")
    expect(page.locator("main blockquote")).to_contain_text("Статья 89")


def credits(page):
    rows = (
        ("e-pohod-askolda-i-dira-860","Русь у стен Константинополя"),
        ("e-usobitsa-synovey-svyatoslava","Гибель Ярополка Святославича"),
        ("e-yazycheskaya-reforma-vladimira","Владимир и Перун"),
        ("e-vojny-s-pechenegami-pri-vladimire","Поход Владимира против печенегов"),
        ("e-kreshchenie-rusi","Васнецов"),
        ("e-russkaya-pravda-yaroslava","Синодальный список Пространной"),
        ("e-pravda-yaroslavichey","Академический список Краткой"),
        ("c-ostromirovo-evangeliye","Иоанн с Прохором"),
        ("e-dogovor-svyatoslava-s-tsimiskhiem-971","не заключение мира"),
    )
    urls = []
    for id, caption in rows:
        page.goto(BASE+"#/entity/"+id, wait_until="domcontentloaded")
        credit = page.locator("main .credit")
        expect(credit).to_contain_text(caption)
        image = page.locator("main .hero-img")
        uri = image.evaluate("async image => (await image.decode(), image.currentSrc)")
        assert uri.startswith(BASE), uri
        urls.append(uri)
        if id in ("e-pravda-yaroslavichey","c-ostromirovo-evangeliye","e-yazycheskaya-reforma-vladimira"):
            shot(page, id+"-credit", page.locator("main .hero-fig"))
    assert len(set(urls[:5])) == 5, urls[:5]

def run():
    requested = os.environ.get("CASES", "pskov").split(",")
    with sync_playwright() as pw:
        for name in requested:
            with pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM") or None, args=["--no-sandbox"]) as browser:
                context = browser.new_context(viewport={"width":int(os.environ.get("TEST_WIDTH","390")),"height":int(os.environ.get("TEST_HEIGHT","844"))},
                    device_scale_factor=2, is_mobile=True,has_touch=True,locale="ru-RU")
                context.route("**",lambda r:r.continue_() if r.request.url.startswith(BASE) else r.abort())
                page = context.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(BASE+"#/",wait_until="domcontentloaded")
                page.get_by_role("button",name="Пропустить").press("Enter",timeout=90000)
                globals()[name](page)
                assert not errors, errors
                print(f"OK {name}: offline learner flow", flush=True)
                context.close()


if __name__ == "__main__":
    run()
